from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
import os
from dotenv import load_dotenv
from openai import OpenAI
import uvicorn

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

if __name__ == "__main__":
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)
