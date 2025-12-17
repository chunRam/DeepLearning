# DeepFlow Project Context Handover

**Generated Date:** 2025-12-17
**Project Name:** DeepFlow (Evolution of Template 2)
**Current Phase:** Phase 7 Completed (Deep Learning Integration)

---

## 1. Project Overview
**Goal:** Create a web-based "LLM Experiment System" where users can visually configure, control, and analyze LLM generation workflows.
**Core Concept:** A node-based interface (React Flow) that visualizes the flow of data (prompts) and memory (context) between components.

## 2. Tech Stack
*   **Frontend:** React (Vite), React Flow (Node UI), Tailwind CSS (Styling), Lucide React (Icons).
*   **Backend:** Python (FastAPI), Uvicorn.
*   **LLM Integration:** 
    - OpenRouter API (`google/gemini-2.0-flash-exp:free` model) - Cloud API
    - **HuggingFace Transformers (GPT-2)** - Local Inference
*   **Deep Learning Features:**
    - **Attention Visualization** - Transformer attention weight heatmap
    - **Token Probability Distribution** - Softmax output analysis
    - **Fine-tuning (LoRA)** - Parameter-efficient training
*   **State Management:** React `useState` & React Flow's internal state.

## 3. Architecture & Data Flow

### 3.1 Original Pipeline (Cloud API)
```
PromptNode → ContextNode ↔ LLMNode → ResultNode
```

### 3.2 New Deep Learning Pipeline (Local Model)
```
LocalLLMNode ──┬──→ AttentionNode (Heatmap)
               ├──→ TokenProbNode (Probability Distribution)
               └──→ ResultNode (Generated Text)

FineTuneNode → (LoRA Training) → Fine-tuned Generation
```

## 4. Current Status (Phase 7 Complete)
*   [x] **UI Overhaul**: Enhanced readability, larger fonts, better contrast
*   [x] **Local Model Inference**: GPT-2/DistilGPT-2 running locally via HuggingFace
*   [x] **Attention Visualization**: Real-time attention heatmap with token importance
*   [x] **Token Probability Analysis**: Per-step probability distribution with top-K alternatives
*   [x] **Fine-tuning (LoRA)**: Parameter-efficient training with real-time loss chart
*   [x] **New Nodes**: LocalLLMNode, AttentionNode, TokenProbNode, FineTuneNode

## 5. File Structure Key Points

### Backend (`backend/`)
*   `main.py` - FastAPI server with all endpoints
*   `local_model.py` - HuggingFace Transformers engine for inference + attention/probability extraction
*   `finetune.py` - LoRA fine-tuning engine with PEFT library
*   `requirements.txt` - Python dependencies (torch, transformers, peft, etc.)

### Frontend (`frontend/src/nodes/`)
*   `LLMNode.tsx` - OpenRouter API node (cloud)
*   `LocalLLMNode.tsx` - Local HuggingFace model node
*   `AttentionNode.tsx` - Attention heatmap visualization
*   `TokenProbNode.tsx` - Token probability distribution chart
*   `FineTuneNode.tsx` - LoRA fine-tuning interface
*   `ContextNode.tsx`, `PromptNode.tsx`, `ResultNode.tsx` - Original nodes

## 6. API Endpoints

### Local Model
- `GET /local/status` - Model status
- `POST /local/load` - Load model (gpt2, distilgpt2, etc.)
- `POST /local/generate` - Generate with attention & probability analysis
- `POST /local/analyze` - Analyze prompt attention only
- `GET /local/models` - Available models list

### Fine-tuning
- `POST /finetune/prepare` - Prepare model with LoRA config
- `POST /finetune/train` - Start training (background)
- `GET /finetune/status` - Training progress & loss history
- `POST /finetune/generate` - Generate with fine-tuned model
- `POST /finetune/save` - Save LoRA adapter

## 7. How to Run

### Backend
```bash
cd backend
pip install -r requirements.txt
python main.py
```

### Frontend
```bash
cd frontend
npm install
npm run dev
```

## 8. Deep Learning Features Explained

### Attention Visualization
- Extracts attention weights from all transformer layers
- Computes global attention by averaging across layers and heads
- Displays as interactive heatmap (token × token)
- Shows token importance (how much each token is attended to)

### Token Probability Distribution
- At each generation step, captures softmax output
- Shows selected token probability and top-K alternatives
- Visualizes confidence over time as bar chart
- Color-coded by probability (green=high, red=low)

### Fine-tuning (LoRA)
- Uses PEFT library for parameter-efficient training
- Only trains ~0.5% of model parameters (LoRA adapters)
- Real-time loss chart during training
- Supports custom training data input

## 9. Key Differentiators for Deep Learning Class

1. **Local Model Inference** - Not just API calls, actual model running locally
2. **Attention Visualization** - Shows understanding of Transformer internals
3. **Probability Analysis** - Demonstrates softmax and sampling understanding
4. **Fine-tuning** - Hands-on experience with model training
5. **Visual Node Interface** - Unique ComfyUI-inspired workflow system
