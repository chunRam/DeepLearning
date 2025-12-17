"""
DeepFlow Fine-tuning Engine
LoRA를 사용한 경량 파인튜닝 시스템
"""

import torch
from transformers import (
    AutoModelForCausalLM, 
    AutoTokenizer, 
    TrainingArguments,
    Trainer,
    DataCollatorForLanguageModeling
)
from typing import Optional, Dict, List, Any
import json
import os
import threading
from dataclasses import dataclass
from datetime import datetime

# LoRA 사용 가능 여부 체크
try:
    from peft import LoraConfig, get_peft_model, TaskType
    PEFT_AVAILABLE = True
except ImportError:
    PEFT_AVAILABLE = False
    print("[FineTuneEngine] PEFT not installed. Install with: pip install peft")

@dataclass
class TrainingStatus:
    """학습 상태 추적"""
    is_training: bool = False
    current_epoch: int = 0
    total_epochs: int = 0
    current_step: int = 0
    total_steps: int = 0
    loss: float = 0.0
    learning_rate: float = 0.0
    elapsed_time: str = ""
    status_message: str = "Idle"
    history: List[Dict] = None
    
    def __post_init__(self):
        if self.history is None:
            self.history = []
    
    def to_dict(self):
        return {
            "is_training": self.is_training,
            "current_epoch": self.current_epoch,
            "total_epochs": self.total_epochs,
            "current_step": self.current_step,
            "total_steps": self.total_steps,
            "loss": self.loss,
            "learning_rate": self.learning_rate,
            "elapsed_time": self.elapsed_time,
            "status_message": self.status_message,
            "history": self.history[-50:]  # 최근 50개만
        }


class FineTuneEngine:
    """LoRA 기반 파인튜닝 엔진"""
    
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
        self.peft_model = None
        self.model_name = None
        self.device = "cuda" if torch.cuda.is_available() else "cpu"
        self.status = TrainingStatus()
        self.training_thread = None
        self._initialized = True
        
        print(f"[FineTuneEngine] Initialized. Device: {self.device}, PEFT: {PEFT_AVAILABLE}")
    
    def prepare_model(self, model_name: str = "gpt2") -> Dict[str, Any]:
        """파인튜닝을 위한 모델 준비"""
        if not PEFT_AVAILABLE:
            return {"error": "PEFT library not installed. Run: pip install peft"}
        
        try:
            print(f"[FineTuneEngine] Preparing model: {model_name}")
            
            self.tokenizer = AutoTokenizer.from_pretrained(model_name)
            self.model = AutoModelForCausalLM.from_pretrained(
                model_name,
                torch_dtype=torch.float32
            )
            
            # 패딩 토큰 설정
            if self.tokenizer.pad_token is None:
                self.tokenizer.pad_token = self.tokenizer.eos_token
                self.model.config.pad_token_id = self.tokenizer.eos_token_id
            
            # LoRA 설정
            lora_config = LoraConfig(
                task_type=TaskType.CAUSAL_LM,
                r=8,  # LoRA rank
                lora_alpha=32,
                lora_dropout=0.1,
                target_modules=["c_attn", "c_proj"] if "gpt2" in model_name else ["q_proj", "v_proj"],
                bias="none"
            )
            
            # PEFT 모델 생성
            self.peft_model = get_peft_model(self.model, lora_config)
            self.peft_model.to(self.device)
            self.model_name = model_name
            
            # 학습 가능 파라미터 계산
            trainable_params = sum(p.numel() for p in self.peft_model.parameters() if p.requires_grad)
            total_params = sum(p.numel() for p in self.peft_model.parameters())
            
            print(f"[FineTuneEngine] Model ready! Trainable: {trainable_params:,} / {total_params:,}")
            
            return {
                "status": "ready",
                "model": model_name,
                "device": self.device,
                "trainable_params": trainable_params,
                "total_params": total_params,
                "trainable_percent": f"{100 * trainable_params / total_params:.2f}%",
                "lora_config": {
                    "r": 8,
                    "alpha": 32,
                    "dropout": 0.1
                }
            }
            
        except Exception as e:
            return {"status": "error", "error": str(e)}
    
    def prepare_dataset(self, texts: List[str], max_length: int = 128) -> Any:
        """텍스트 데이터를 학습용 데이터셋으로 변환"""
        if self.tokenizer is None:
            raise ValueError("Model not prepared. Call prepare_model first.")
        
        # 간단한 Dataset 클래스
        class TextDataset(torch.utils.data.Dataset):
            def __init__(self, encodings):
                self.encodings = encodings
            
            def __len__(self):
                return len(self.encodings["input_ids"])
            
            def __getitem__(self, idx):
                return {
                    "input_ids": self.encodings["input_ids"][idx],
                    "attention_mask": self.encodings["attention_mask"][idx],
                    "labels": self.encodings["input_ids"][idx].clone()
                }
        
        # 토큰화
        encodings = self.tokenizer(
            texts,
            truncation=True,
            padding="max_length",
            max_length=max_length,
            return_tensors="pt"
        )
        
        return TextDataset(encodings)
    
    def train(
        self,
        texts: List[str],
        epochs: int = 3,
        batch_size: int = 4,
        learning_rate: float = 5e-5,
        max_length: int = 128
    ) -> Dict[str, Any]:
        """파인튜닝 실행"""
        if self.peft_model is None:
            return {"error": "Model not prepared. Call prepare_model first."}
        
        if self.status.is_training:
            return {"error": "Training already in progress"}
        
        def training_job():
            try:
                self.status.is_training = True
                self.status.status_message = "Preparing dataset..."
                self.status.total_epochs = epochs
                self.status.history = []
                
                start_time = datetime.now()
                
                # 데이터셋 준비
                dataset = self.prepare_dataset(texts, max_length)
                
                self.status.status_message = "Starting training..."
                
                # Data Collator
                data_collator = DataCollatorForLanguageModeling(
                    tokenizer=self.tokenizer,
                    mlm=False
                )
                
                # 학습 인자
                training_args = TrainingArguments(
                    output_dir="./finetune_output",
                    num_train_epochs=epochs,
                    per_device_train_batch_size=batch_size,
                    learning_rate=learning_rate,
                    logging_steps=1,
                    save_steps=100,
                    save_total_limit=2,
                    remove_unused_columns=False,
                    report_to="none",
                    fp16=False,
                    dataloader_pin_memory=False
                )
                
                # Custom callback for status updates
                class StatusCallback:
                    def __init__(self, engine):
                        self.engine = engine
                    
                    def on_log(self, args, state, control, logs=None, **kwargs):
                        if logs:
                            self.engine.status.current_step = state.global_step
                            self.engine.status.total_steps = state.max_steps
                            self.engine.status.current_epoch = int(state.epoch) if state.epoch else 0
                            self.engine.status.loss = logs.get("loss", 0)
                            self.engine.status.learning_rate = logs.get("learning_rate", 0)
                            
                            elapsed = datetime.now() - start_time
                            self.engine.status.elapsed_time = str(elapsed).split(".")[0]
                            self.engine.status.status_message = f"Training... Step {state.global_step}/{state.max_steps}"
                            
                            self.engine.status.history.append({
                                "step": state.global_step,
                                "loss": logs.get("loss", 0),
                                "lr": logs.get("learning_rate", 0),
                                "epoch": state.epoch
                            })
                
                # Trainer
                trainer = Trainer(
                    model=self.peft_model,
                    args=training_args,
                    train_dataset=dataset,
                    data_collator=data_collator
                )
                
                # 학습 실행
                trainer.train()
                
                self.status.status_message = "Training complete!"
                self.status.is_training = False
                
            except Exception as e:
                self.status.status_message = f"Error: {str(e)}"
                self.status.is_training = False
                print(f"[FineTuneEngine] Training error: {e}")
        
        # 백그라운드 스레드에서 학습 실행
        self.training_thread = threading.Thread(target=training_job)
        self.training_thread.start()
        
        return {
            "status": "started",
            "message": f"Training started with {len(texts)} samples for {epochs} epochs"
        }
    
    def get_status(self) -> Dict[str, Any]:
        """현재 학습 상태 반환"""
        return self.status.to_dict()
    
    def generate_with_finetuned(
        self,
        prompt: str,
        max_new_tokens: int = 50,
        temperature: float = 0.7
    ) -> Dict[str, Any]:
        """파인튜닝된 모델로 생성"""
        if self.peft_model is None:
            return {"error": "No fine-tuned model available"}
        
        try:
            self.peft_model.eval()
            inputs = self.tokenizer(prompt, return_tensors="pt").to(self.device)
            
            with torch.no_grad():
                outputs = self.peft_model.generate(
                    **inputs,
                    max_new_tokens=max_new_tokens,
                    temperature=temperature if temperature > 0 else 1.0,
                    do_sample=temperature > 0,
                    pad_token_id=self.tokenizer.pad_token_id
                )
            
            generated_text = self.tokenizer.decode(outputs[0], skip_special_tokens=True)
            
            return {
                "status": "success",
                "prompt": prompt,
                "generated_text": generated_text,
                "new_text": generated_text[len(prompt):]
            }
            
        except Exception as e:
            return {"error": str(e)}
    
    def save_adapter(self, path: str = "./lora_adapter") -> Dict[str, Any]:
        """LoRA 어댑터 저장"""
        if self.peft_model is None:
            return {"error": "No fine-tuned model to save"}
        
        try:
            self.peft_model.save_pretrained(path)
            return {"status": "saved", "path": path}
        except Exception as e:
            return {"error": str(e)}


# 전역 엔진 인스턴스
finetune_engine = FineTuneEngine()
