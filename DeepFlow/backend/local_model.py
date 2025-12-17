"""
DeepFlow Local Model Engine
로컬 HuggingFace 모델을 사용한 추론, Attention 시각화, 토큰 확률 분석
"""

import torch
import torch.nn.functional as F
from transformers import AutoModelForCausalLM, AutoTokenizer, GPT2LMHeadModel, GPT2Tokenizer
from typing import Optional, Dict, List, Tuple, Any
import numpy as np
import json
import threading

class LocalModelEngine:
    """로컬 LLM 모델 엔진 - Attention 시각화 및 토큰 확률 분석 지원"""
    
    _instance = None
    _lock = threading.Lock()
    
    def __new__(cls):
        if cls._instance is None:
            with cls._lock:
                if cls._instance is None:
                    cls._instance = super().__new__(cls)
                    cls._instance._initialized = False
        return cls._instance
    
    def __init__(self):
        if self._initialized:
            return
            
        self.model = None
        self.tokenizer = None
        self.model_name = None
        self.device = "cuda" if torch.cuda.is_available() else "cpu"
        self._initialized = True
        print(f"[LocalModelEngine] Initialized. Device: {self.device}")
    
    def load_model(self, model_name: str = "gpt2") -> Dict[str, Any]:
        """모델 로드 (싱글톤 패턴으로 재로드 방지)"""
        if self.model_name == model_name and self.model is not None:
            return {
                "status": "already_loaded",
                "model": model_name,
                "device": self.device
            }
        
        try:
            print(f"[LocalModelEngine] Loading model: {model_name}")
            
            # GPT-2 계열 모델
            if "gpt2" in model_name.lower():
                self.tokenizer = GPT2Tokenizer.from_pretrained(model_name)
                self.model = GPT2LMHeadModel.from_pretrained(
                    model_name,
                    output_attentions=True,
                    output_hidden_states=True
                )
            else:
                # 일반 HuggingFace 모델
                self.tokenizer = AutoTokenizer.from_pretrained(model_name, trust_remote_code=True)
                self.model = AutoModelForCausalLM.from_pretrained(
                    model_name,
                    output_attentions=True,
                    output_hidden_states=True,
                    trust_remote_code=True,
                    torch_dtype=torch.float16 if self.device == "cuda" else torch.float32
                )
            
            # 패딩 토큰 설정
            if self.tokenizer.pad_token is None:
                self.tokenizer.pad_token = self.tokenizer.eos_token
            
            self.model.to(self.device)
            self.model.eval()
            self.model_name = model_name
            
            # 모델 정보 수집
            total_params = sum(p.numel() for p in self.model.parameters())
            
            print(f"[LocalModelEngine] Model loaded successfully!")
            return {
                "status": "loaded",
                "model": model_name,
                "device": self.device,
                "parameters": total_params,
                "parameters_readable": f"{total_params / 1e6:.1f}M"
            }
            
        except Exception as e:
            print(f"[LocalModelEngine] Error loading model: {e}")
            return {"status": "error", "error": str(e)}
    
    def generate_with_analysis(
        self,
        prompt: str,
        max_new_tokens: int = 50,
        temperature: float = 0.7,
        top_p: float = 0.9,
        top_k: int = 50,
        do_sample: bool = True
    ) -> Dict[str, Any]:
        """
        텍스트 생성 + Attention 분석 + 토큰 확률 분석
        
        Returns:
            - generated_text: 생성된 텍스트
            - tokens: 토큰 리스트
            - attention_weights: 각 레이어별 attention 가중치
            - token_probabilities: 각 생성 단계별 토큰 확률 분포
        """
        if self.model is None:
            return {"error": "Model not loaded. Call load_model() first."}
        
        try:
            # 입력 토큰화
            inputs = self.tokenizer(prompt, return_tensors="pt", padding=True)
            input_ids = inputs["input_ids"].to(self.device)
            attention_mask = inputs["attention_mask"].to(self.device)
            
            input_length = input_ids.shape[1]
            input_tokens = self.tokenizer.convert_ids_to_tokens(input_ids[0].tolist())
            
            # 생성 결과 저장
            all_token_probs = []
            all_top_tokens = []
            generated_tokens = []
            
            # 단계별 생성 (attention과 확률 추출을 위해)
            current_ids = input_ids.clone()
            current_mask = attention_mask.clone()
            
            with torch.no_grad():
                for step in range(max_new_tokens):
                    outputs = self.model(
                        input_ids=current_ids,
                        attention_mask=current_mask,
                        output_attentions=True,
                        output_hidden_states=True
                    )
                    
                    # 다음 토큰 로짓
                    next_token_logits = outputs.logits[:, -1, :]
                    
                    # Temperature 적용
                    if temperature > 0:
                        next_token_logits = next_token_logits / temperature
                    
                    # Softmax로 확률 변환
                    probs = F.softmax(next_token_logits, dim=-1)
                    
                    # Top-K 확률과 토큰 추출
                    top_probs, top_indices = torch.topk(probs[0], min(top_k, probs.shape[-1]))
                    top_tokens_step = [
                        {
                            "token": self.tokenizer.decode([idx.item()]),
                            "token_id": idx.item(),
                            "probability": prob.item()
                        }
                        for prob, idx in zip(top_probs, top_indices)
                    ]
                    all_top_tokens.append(top_tokens_step[:10])  # 상위 10개만 저장
                    
                    # 다음 토큰 샘플링
                    if do_sample:
                        # Top-P (nucleus) 샘플링
                        sorted_probs, sorted_indices = torch.sort(probs, descending=True)
                        cumulative_probs = torch.cumsum(sorted_probs, dim=-1)
                        
                        # top_p 이후 토큰 제거
                        sorted_indices_to_remove = cumulative_probs > top_p
                        sorted_indices_to_remove[..., 1:] = sorted_indices_to_remove[..., :-1].clone()
                        sorted_indices_to_remove[..., 0] = False
                        
                        indices_to_remove = sorted_indices_to_remove.scatter(
                            dim=-1, index=sorted_indices, src=sorted_indices_to_remove
                        )
                        probs[indices_to_remove] = 0
                        probs = probs / probs.sum()
                        
                        next_token = torch.multinomial(probs, num_samples=1)
                    else:
                        next_token = torch.argmax(probs, dim=-1, keepdim=True)
                    
                    # 토큰 확률 저장
                    selected_prob = probs[0, next_token[0, 0]].item()
                    selected_token = self.tokenizer.decode(next_token[0].tolist())
                    
                    all_token_probs.append({
                        "step": step,
                        "token": selected_token,
                        "token_id": next_token[0, 0].item(),
                        "probability": selected_prob,
                        "top_alternatives": top_tokens_step[:5]
                    })
                    generated_tokens.append(selected_token)
                    
                    # EOS 체크
                    if next_token[0, 0].item() == self.tokenizer.eos_token_id:
                        break
                    
                    # 다음 단계를 위해 토큰 추가
                    current_ids = torch.cat([current_ids, next_token], dim=-1)
                    current_mask = torch.cat([
                        current_mask,
                        torch.ones((1, 1), device=self.device)
                    ], dim=-1)
            
            # 최종 Attention 추출 (마지막 forward pass에서)
            with torch.no_grad():
                final_outputs = self.model(
                    input_ids=current_ids,
                    attention_mask=current_mask,
                    output_attentions=True
                )
            
            # Attention 가중치 처리
            attention_data = self._process_attention(
                final_outputs.attentions,
                self.tokenizer.convert_ids_to_tokens(current_ids[0].tolist())
            )
            
            # 생성된 전체 텍스트
            generated_text = self.tokenizer.decode(current_ids[0], skip_special_tokens=True)
            
            return {
                "status": "success",
                "prompt": prompt,
                "generated_text": generated_text,
                "new_text": generated_text[len(prompt):],
                "input_tokens": input_tokens,
                "generated_tokens": generated_tokens,
                "all_tokens": self.tokenizer.convert_ids_to_tokens(current_ids[0].tolist()),
                "token_probabilities": all_token_probs,
                "attention": attention_data,
                "config": {
                    "temperature": temperature,
                    "top_p": top_p,
                    "top_k": top_k,
                    "max_new_tokens": max_new_tokens
                }
            }
            
        except Exception as e:
            import traceback
            return {"error": str(e), "traceback": traceback.format_exc()}
    
    def _process_attention(
        self,
        attentions: Tuple[torch.Tensor, ...],
        tokens: List[str]
    ) -> Dict[str, Any]:
        """Attention 가중치를 시각화용 데이터로 변환"""
        
        num_layers = len(attentions)
        num_heads = attentions[0].shape[1]
        seq_len = attentions[0].shape[-1]
        
        # 각 레이어별 평균 attention
        layer_attention = []
        for layer_idx, layer_attn in enumerate(attentions):
            # [batch, heads, seq, seq] -> [seq, seq] (head 평균)
            avg_attn = layer_attn[0].mean(dim=0).cpu().numpy()
            layer_attention.append({
                "layer": layer_idx,
                "attention_matrix": avg_attn.tolist(),
                "shape": list(avg_attn.shape)
            })
        
        # 전체 레이어 평균 attention
        all_layers_attn = torch.stack([a[0].mean(dim=0) for a in attentions])
        global_avg_attn = all_layers_attn.mean(dim=0).cpu().numpy()
        
        # 토큰별 attention 요약 (각 토큰이 얼마나 주목받는지)
        token_importance = global_avg_attn.sum(axis=0) / global_avg_attn.sum()
        
        # 헤드별 attention 패턴 (첫 번째 레이어)
        head_patterns = []
        first_layer_attn = attentions[0][0]  # [heads, seq, seq]
        for head_idx in range(min(num_heads, 4)):  # 처음 4개 헤드만
            head_attn = first_layer_attn[head_idx].cpu().numpy()
            head_patterns.append({
                "head": head_idx,
                "attention_matrix": head_attn.tolist()
            })
        
        return {
            "num_layers": num_layers,
            "num_heads": num_heads,
            "sequence_length": seq_len,
            "tokens": tokens,
            "global_attention": global_avg_attn.tolist(),
            "token_importance": token_importance.tolist(),
            "layer_attention": layer_attention[:4],  # 처음 4개 레이어만
            "head_patterns": head_patterns
        }
    
    def analyze_prompt(self, prompt: str) -> Dict[str, Any]:
        """프롬프트만 분석 (생성 없이 Attention만 확인)"""
        if self.model is None:
            return {"error": "Model not loaded"}
        
        try:
            inputs = self.tokenizer(prompt, return_tensors="pt")
            input_ids = inputs["input_ids"].to(self.device)
            
            with torch.no_grad():
                outputs = self.model(
                    input_ids=input_ids,
                    output_attentions=True,
                    output_hidden_states=True
                )
            
            tokens = self.tokenizer.convert_ids_to_tokens(input_ids[0].tolist())
            attention_data = self._process_attention(outputs.attentions, tokens)
            
            # 다음 토큰 예측 (Top-10)
            next_token_logits = outputs.logits[0, -1, :]
            probs = F.softmax(next_token_logits, dim=-1)
            top_probs, top_indices = torch.topk(probs, 10)
            
            next_token_predictions = [
                {
                    "token": self.tokenizer.decode([idx.item()]),
                    "probability": prob.item()
                }
                for prob, idx in zip(top_probs, top_indices)
            ]
            
            return {
                "status": "success",
                "prompt": prompt,
                "tokens": tokens,
                "token_count": len(tokens),
                "attention": attention_data,
                "next_token_predictions": next_token_predictions
            }
            
        except Exception as e:
            return {"error": str(e)}
    
    def get_model_info(self) -> Dict[str, Any]:
        """현재 로드된 모델 정보"""
        if self.model is None:
            return {"status": "no_model", "message": "No model loaded"}
        
        return {
            "status": "loaded",
            "model_name": self.model_name,
            "device": self.device,
            "parameters": sum(p.numel() for p in self.model.parameters()),
            "vocabulary_size": self.tokenizer.vocab_size,
            "model_type": type(self.model).__name__
        }


# 전역 엔진 인스턴스
engine = LocalModelEngine()
