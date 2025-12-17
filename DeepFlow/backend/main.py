from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
import os
from dotenv import load_dotenv
from openai import OpenAI
import uvicorn
from typing import Optional, List, Dict, Any

# Load env variables including OPENROUTER_API_KEY
load_dotenv()

app = FastAPI(title="DeepFlow API")

# Allow CORS for frontend
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Initialize OpenRouter Client
client = OpenAI(
  base_url="https://openrouter.ai/api/v1",
  api_key=os.getenv("OPENROUTER_API_KEY"),
)

# Local Model Engine (Lazy Import)
local_engine = None

def get_local_engine():
    global local_engine
    if local_engine is None:
        from local_model import LocalModelEngine
        local_engine = LocalModelEngine()
    return local_engine

from fastapi.responses import StreamingResponse
import json

class GenerateRequest(BaseModel):
    system_prompt: str = ""
    user_prompt: str = ""
    messages: list[dict] = [] # Supports full history: [{"role": "user", "content": "..."}]
    model: str
    temperature: float
    top_p: float = 1.0
    top_k: int = 40

class LocalGenerateRequest(BaseModel):
    """로컬 모델 생성 요청"""
    prompt: str
    max_new_tokens: int = 50
    temperature: float = 0.7
    top_p: float = 0.9
    top_k: int = 50
    do_sample: bool = True

class LoadModelRequest(BaseModel):
    """모델 로드 요청"""
    model_name: str = "gpt2"

class AnalyzeRequest(BaseModel):
    """프롬프트 분석 요청"""
    prompt: str

@app.get("/")
def read_root():
    return {"status": "ok", "message": "DeepFlow Backend is running"}

@app.post("/generate")
def generate(req: GenerateRequest):
    def event_stream():
        try:
            # Construct messages: Use provided history OR build valid prompt
            final_messages = req.messages if req.messages else []
            
            # If no history, build from prompts (fallback/legacy)
            if not final_messages:
                if req.system_prompt:
                    final_messages.append({"role": "system", "content": req.system_prompt})
                if req.user_prompt:
                    final_messages.append({"role": "user", "content": req.user_prompt})
            
            stream = client.chat.completions.create(
                extra_headers={
                    "HTTP-Referer": "http://localhost:5173",
                    "X-Title": "DeepFlow",
                },
                model=req.model,
                messages=final_messages,
                temperature=req.temperature,
                top_p=req.top_p,
                extra_body={"top_k": req.top_k}, # OpenRouter uses extra_body for params not in core OpenAI spec
                stream=True,
            )
            for chunk in stream:
                if chunk.choices[0].delta.content:
                    yield f"data: {json.dumps({'content': chunk.choices[0].delta.content})}\n\n"
            yield "data: [DONE]\n\n"
        except Exception as e:
            print(f"Error: {e}")
            yield f"data: {json.dumps({'error': str(e)})}\n\n"

    return StreamingResponse(event_stream(), media_type="text/event-stream")


# ============================================
# LOCAL MODEL ENDPOINTS (HuggingFace)
# ============================================

@app.get("/local/status")
def local_model_status():
    """로컬 모델 상태 확인"""
    try:
        engine = get_local_engine()
        return engine.get_model_info()
    except Exception as e:
        return {"status": "error", "error": str(e)}

@app.post("/local/load")
def load_local_model(req: LoadModelRequest):
    """로컬 모델 로드"""
    try:
        engine = get_local_engine()
        result = engine.load_model(req.model_name)
        return result
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/local/generate")
def local_generate(req: LocalGenerateRequest):
    """
    로컬 모델로 텍스트 생성
    Attention 가중치와 토큰 확률 분포 포함
    """
    try:
        engine = get_local_engine()
        
        if engine.model is None:
            # 모델이 없으면 기본 GPT-2 로드
            engine.load_model("gpt2")
        
        result = engine.generate_with_analysis(
            prompt=req.prompt,
            max_new_tokens=req.max_new_tokens,
            temperature=req.temperature,
            top_p=req.top_p,
            top_k=req.top_k,
            do_sample=req.do_sample
        )
        return result
    except Exception as e:
        import traceback
        raise HTTPException(status_code=500, detail=f"{str(e)}\n{traceback.format_exc()}")

@app.post("/local/analyze")
def analyze_prompt(req: AnalyzeRequest):
    """
    프롬프트 분석 (생성 없이 Attention만 확인)
    """
    try:
        engine = get_local_engine()
        
        if engine.model is None:
            engine.load_model("gpt2")
        
        result = engine.analyze_prompt(req.prompt)
        return result
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/local/models")
def available_models():
    """사용 가능한 모델 목록"""
    return {
        "models": [
            {
                "id": "gpt2",
                "name": "GPT-2 (124M)",
                "description": "OpenAI GPT-2 Small - 가벼운 테스트용",
                "parameters": "124M",
                "recommended": True
            },
            {
                "id": "gpt2-medium",
                "name": "GPT-2 Medium (355M)",
                "description": "GPT-2 중간 크기 - 더 나은 품질",
                "parameters": "355M",
                "recommended": False
            },
            {
                "id": "gpt2-large",
                "name": "GPT-2 Large (774M)",
                "description": "GPT-2 대형 - 높은 품질 (메모리 주의)",
                "parameters": "774M",
                "recommended": False
            },
            {
                "id": "distilgpt2",
                "name": "DistilGPT-2 (82M)",
                "description": "경량화된 GPT-2 - 가장 빠름",
                "parameters": "82M",
                "recommended": False
            }
        ]
    }


# ============================================
# FINE-TUNING ENDPOINTS (LoRA)
# ============================================

# Fine-tune Engine (Lazy Import)
finetune_engine_instance = None

def get_finetune_engine():
    global finetune_engine_instance
    if finetune_engine_instance is None:
        from finetune import FineTuneEngine
        finetune_engine_instance = FineTuneEngine()
    return finetune_engine_instance


class FineTuneRequest(BaseModel):
    """파인튜닝 요청"""
    texts: List[str]
    epochs: int = 3
    batch_size: int = 4
    learning_rate: float = 5e-5
    max_length: int = 128


class FineTuneGenerateRequest(BaseModel):
    """파인튜닝 모델 생성 요청"""
    prompt: str
    max_new_tokens: int = 50
    temperature: float = 0.7


@app.post("/finetune/prepare")
def prepare_finetune(req: LoadModelRequest):
    """파인튜닝을 위한 모델 준비 (LoRA 설정)"""
    try:
        engine = get_finetune_engine()
        result = engine.prepare_model(req.model_name)
        return result
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/finetune/train")
def start_finetune(req: FineTuneRequest):
    """파인튜닝 시작 (백그라운드 실행)"""
    try:
        engine = get_finetune_engine()
        result = engine.train(
            texts=req.texts,
            epochs=req.epochs,
            batch_size=req.batch_size,
            learning_rate=req.learning_rate,
            max_length=req.max_length
        )
        return result
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@app.get("/finetune/status")
def finetune_status():
    """파인튜닝 진행 상태"""
    try:
        engine = get_finetune_engine()
        return engine.get_status()
    except Exception as e:
        return {"error": str(e)}


@app.post("/finetune/generate")
def finetune_generate(req: FineTuneGenerateRequest):
    """파인튜닝된 모델로 텍스트 생성"""
    try:
        engine = get_finetune_engine()
        result = engine.generate_with_finetuned(
            prompt=req.prompt,
            max_new_tokens=req.max_new_tokens,
            temperature=req.temperature
        )
        return result
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/finetune/save")
def save_adapter():
    """LoRA 어댑터 저장"""
    try:
        engine = get_finetune_engine()
        result = engine.save_adapter()
        return result
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


if __name__ == "__main__":
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)
