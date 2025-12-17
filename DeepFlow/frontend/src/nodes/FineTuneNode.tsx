import { Handle, Position, type NodeProps } from '@xyflow/react';
import { useState, useEffect, useRef } from 'react';

interface TrainingStatus {
    is_training: boolean;
    current_epoch: number;
    total_epochs: number;
    current_step: number;
    total_steps: number;
    loss: number;
    learning_rate: number;
    elapsed_time: string;
    status_message: string;
    history: Array<{
        step: number;
        loss: number;
        lr: number;
        epoch: number;
    }>;
}

export default function FineTuneNode({ id: _id, data: _data }: NodeProps) {
    const [trainingData, setTrainingData] = useState<string>(
`The capital of France is Paris.
Machine learning is a subset of artificial intelligence.
Python is a popular programming language.
Deep learning uses neural networks with many layers.
The sun rises in the east and sets in the west.`
    );
    const [status, setStatus] = useState<TrainingStatus | null>(null);
    const [modelReady, setModelReady] = useState(false);
    const [isLoading, setIsLoading] = useState(false);
    const [selectedModel, setSelectedModel] = useState("distilgpt2");
    
    // Parameters
    const [epochs, setEpochs] = useState(3);
    const [batchSize] = useState(2);
    const [learningRate, setLearningRate] = useState(5e-5);
    
    // Generation
    const [genPrompt, setGenPrompt] = useState("The capital of");
    const [genResult, setGenResult] = useState("");
    
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const pollInterval = useRef<number | null>(null);

    // Poll training status
    useEffect(() => {
        if (status?.is_training) {
            pollInterval.current = window.setInterval(async () => {
                try {
                    const res = await fetch('http://localhost:8000/finetune/status');
                    const data = await res.json();
                    setStatus(data);
                    
                    if (!data.is_training) {
                        if (pollInterval.current) {
                            clearInterval(pollInterval.current);
                        }
                    }
                } catch (e) {
                    console.error('Status poll error:', e);
                }
            }, 1000);
        }
        
        return () => {
            if (pollInterval.current) {
                clearInterval(pollInterval.current);
            }
        };
    }, [status?.is_training]);

    // Draw loss chart
    useEffect(() => {
        if (!status?.history || status.history.length === 0 || !canvasRef.current) return;
        
        const canvas = canvasRef.current;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        
        const history = status.history;
        const width = canvas.width;
        const height = canvas.height;
        
        // Clear
        ctx.fillStyle = '#0a0a0a';
        ctx.fillRect(0, 0, width, height);
        
        // Draw grid
        ctx.strokeStyle = '#333';
        ctx.lineWidth = 0.5;
        for (let i = 0; i <= 4; i++) {
            const y = (height / 4) * i;
            ctx.beginPath();
            ctx.moveTo(0, y);
            ctx.lineTo(width, y);
            ctx.stroke();
        }
        
        // Find max loss for scaling
        const maxLoss = Math.max(...history.map(h => h.loss), 1);
        
        // Draw loss line
        ctx.strokeStyle = '#f59e0b';
        ctx.lineWidth = 2;
        ctx.beginPath();
        
        history.forEach((h, idx) => {
            const x = (idx / Math.max(history.length - 1, 1)) * width;
            const y = height - (h.loss / maxLoss) * height * 0.9;
            
            if (idx === 0) {
                ctx.moveTo(x, y);
            } else {
                ctx.lineTo(x, y);
            }
        });
        ctx.stroke();
        
        // Draw gradient fill
        const gradient = ctx.createLinearGradient(0, 0, 0, height);
        gradient.addColorStop(0, 'rgba(245, 158, 11, 0.3)');
        gradient.addColorStop(1, 'rgba(245, 158, 11, 0)');
        
        ctx.fillStyle = gradient;
        ctx.lineTo(width, height);
        ctx.lineTo(0, height);
        ctx.closePath();
        ctx.fill();
        
    }, [status?.history]);

    const prepareModel = async () => {
        setIsLoading(true);
        try {
            const res = await fetch('http://localhost:8000/finetune/prepare', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ model_name: selectedModel })
            });
            const data = await res.json();
            if (data.status === 'ready') {
                setModelReady(true);
            }
        } catch (e) {
            console.error('Prepare error:', e);
        } finally {
            setIsLoading(false);
        }
    };

    const startTraining = async () => {
        const texts = trainingData.split('\n').filter(t => t.trim().length > 0);
        if (texts.length < 2) {
            alert('최소 2개 이상의 학습 문장이 필요합니다.');
            return;
        }
        
        try {
            const res = await fetch('http://localhost:8000/finetune/train', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    texts: texts,
                    epochs: epochs,
                    batch_size: batchSize,
                    learning_rate: learningRate,
                    max_length: 64
                })
            });
            const data = await res.json();
            if (data.status === 'started') {
                setStatus({
                    is_training: true,
                    current_epoch: 0,
                    total_epochs: epochs,
                    current_step: 0,
                    total_steps: 0,
                    loss: 0,
                    learning_rate: learningRate,
                    elapsed_time: "0:00:00",
                    status_message: "Starting...",
                    history: []
                });
            }
        } catch (e) {
            console.error('Training error:', e);
        }
    };

    const generateText = async () => {
        try {
            const res = await fetch('http://localhost:8000/finetune/generate', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    prompt: genPrompt,
                    max_new_tokens: 30,
                    temperature: 0.7
                })
            });
            const data = await res.json();
            setGenResult(data.generated_text || data.error || "");
        } catch (e) {
            setGenResult(`Error: ${e}`);
        }
    };

    const progressPercent = status?.total_steps 
        ? (status.current_step / status.total_steps) * 100 
        : 0;

    return (
        <div className="bg-[#2b2b2b] border-2 border-[#3d3d3d] rounded-xl shadow-2xl w-[400px] overflow-hidden flex flex-col hover:border-amber-500/30 transition-all">
            {/* Header */}
            <div className="bg-[#363636] px-3 py-1.5 flex justify-between items-center border-b border-[#3d3d3d]">
                <div className="flex items-center gap-2">
                    <span className="text-xs">🎯</span>
                    <span className="text-xs font-bold text-gray-200">Fine-Tuning (LoRA)</span>
                </div>
                <div className="flex items-center gap-2">
                    <span className={`w-2 h-2 rounded-full ${
                        status?.is_training ? 'bg-amber-500' : 
                        modelReady ? 'bg-green-500' : 'bg-gray-500'
                    }`}></span>
                    <span className="text-[10px] text-gray-400">
                        {status?.is_training ? 'Training' : modelReady ? 'Ready' : 'Idle'}
                    </span>
                </div>
            </div>

            {/* Model Selection */}
            <div className="p-4 border-b border-[#2a2a2a] bg-gradient-to-br from-[#1e1e1e] to-[#151515]">
                <div className="flex gap-2">
                    <select
                        value={selectedModel}
                        onChange={(e) => setSelectedModel(e.target.value)}
                        disabled={modelReady || isLoading}
                        className="flex-1 bg-[#1a1a1a] border-2 border-[#3d3d3d] text-sm text-white p-2 rounded-lg disabled:opacity-50"
                    >
                        <option value="distilgpt2">DistilGPT-2 (82M) ⚡</option>
                        <option value="gpt2">GPT-2 (124M)</option>
                    </select>
                    <button
                        onClick={prepareModel}
                        disabled={modelReady || isLoading}
                        className="bg-amber-600 hover:bg-amber-500 disabled:bg-gray-600 text-white text-xs font-bold px-4 py-2 rounded-lg transition-all"
                    >
                        {isLoading ? '⏳' : modelReady ? '✓' : '🔧 Prepare'}
                    </button>
                </div>
            </div>

            {/* Training Data Input */}
            <div className="p-4 flex flex-col gap-3">
                <div className="text-xs text-gray-100 font-bold tracking-wide flex justify-between">
                    <span>Training Data</span>
                    <span className="text-amber-300 font-mono">
                        {trainingData.split('\n').filter(t => t.trim()).length} samples
                    </span>
                </div>
                <textarea
                    value={trainingData}
                    onChange={(e) => setTrainingData(e.target.value)}
                    disabled={status?.is_training}
                    className="w-full bg-[#1a1a1a] border-2 border-[#3d3d3d] text-xs text-white p-3 rounded-lg h-28 resize-y focus:outline-none focus:border-amber-500 font-mono disabled:opacity-50"
                    placeholder="한 줄에 하나의 학습 문장을 입력하세요..."
                />
            </div>

            {/* Training Parameters */}
            <div className="px-4 pb-4 flex gap-2">
                <div className="flex-1 bg-[#1a1a1a]/50 p-2 rounded-lg border border-[#2a2a2a]">
                    <div className="flex justify-between text-[10px] text-gray-300 mb-1">
                        <span>Epochs</span>
                        <span className="text-amber-300">{epochs}</span>
                    </div>
                    <input type="range" min="1" max="10" value={epochs}
                        onChange={(e) => setEpochs(parseInt(e.target.value))}
                        className="w-full h-1.5 accent-amber-500"
                        disabled={status?.is_training}
                    />
                </div>
                <div className="flex-1 bg-[#1a1a1a]/50 p-2 rounded-lg border border-[#2a2a2a]">
                    <div className="flex justify-between text-[10px] text-gray-300 mb-1">
                        <span>LR</span>
                        <span className="text-amber-300">{learningRate.toExponential(0)}</span>
                    </div>
                    <input type="range" min="-6" max="-3" step="0.5"
                        value={Math.log10(learningRate)}
                        onChange={(e) => setLearningRate(Math.pow(10, parseFloat(e.target.value)))}
                        className="w-full h-1.5 accent-amber-500"
                        disabled={status?.is_training}
                    />
                </div>
            </div>

            {/* Start Training Button */}
            <div className="px-4 pb-4">
                <button
                    onClick={startTraining}
                    disabled={!modelReady || status?.is_training}
                    className={`
                        w-full py-3 rounded-lg font-bold text-sm transition-all flex items-center justify-center gap-2
                        ${!modelReady || status?.is_training
                            ? 'bg-gray-700 text-gray-500 cursor-not-allowed'
                            : 'bg-gradient-to-r from-amber-600 to-amber-500 hover:from-amber-500 hover:to-amber-400 text-white shadow-lg shadow-amber-500/30'
                        }
                    `}
                >
                    {status?.is_training ? (
                        <>
                            <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                            <span>Training... {progressPercent.toFixed(0)}%</span>
                        </>
                    ) : (
                        <>
                            <span>🎯</span>
                            <span>Start Fine-Tuning</span>
                        </>
                    )}
                </button>
            </div>

            {/* Training Progress */}
            {status && (
                <div className="px-4 pb-4">
                    {/* Progress Bar */}
                    <div className="mb-3">
                        <div className="flex justify-between text-xs text-gray-400 mb-1">
                            <span>{status.status_message}</span>
                            <span>{status.elapsed_time}</span>
                        </div>
                        <div className="w-full h-2 bg-[#111] rounded-full overflow-hidden border border-[#333]">
                            <div
                                className="h-full bg-gradient-to-r from-amber-600 to-amber-400 transition-all duration-300"
                                style={{ width: `${progressPercent}%` }}
                            />
                        </div>
                    </div>

                    {/* Stats */}
                    <div className="grid grid-cols-3 gap-2 mb-3">
                        <div className="bg-[#1a1a1a] p-2 rounded text-center">
                            <div className="text-amber-300 font-mono text-sm">{status.current_epoch}/{status.total_epochs}</div>
                            <div className="text-[10px] text-gray-500">Epoch</div>
                        </div>
                        <div className="bg-[#1a1a1a] p-2 rounded text-center">
                            <div className="text-amber-300 font-mono text-sm">{status.loss.toFixed(4)}</div>
                            <div className="text-[10px] text-gray-500">Loss</div>
                        </div>
                        <div className="bg-[#1a1a1a] p-2 rounded text-center">
                            <div className="text-amber-300 font-mono text-sm">{status.current_step}</div>
                            <div className="text-[10px] text-gray-500">Steps</div>
                        </div>
                    </div>

                    {/* Loss Chart */}
                    <div className="bg-[#0a0a0a] border border-[#333] rounded-lg p-2">
                        <div className="text-[10px] text-gray-500 mb-1">Loss History</div>
                        <canvas ref={canvasRef} width={340} height={60} className="w-full rounded" />
                    </div>
                </div>
            )}

            {/* Generation Test */}
            {modelReady && !status?.is_training && (
                <div className="px-4 pb-4 border-t border-[#2a2a2a] pt-4">
                    <div className="text-xs text-gray-100 font-bold tracking-wide mb-2">Test Fine-tuned Model</div>
                    <div className="flex gap-2 mb-2">
                        <input
                            type="text"
                            value={genPrompt}
                            onChange={(e) => setGenPrompt(e.target.value)}
                            className="flex-1 bg-[#1a1a1a] border-2 border-[#3d3d3d] text-sm text-white p-2 rounded-lg focus:outline-none focus:border-amber-500"
                            placeholder="Test prompt..."
                        />
                        <button
                            onClick={generateText}
                            className="bg-green-600 hover:bg-green-500 text-white text-xs font-bold px-3 py-2 rounded-lg"
                        >
                            Generate
                        </button>
                    </div>
                    {genResult && (
                        <div className="bg-[#1a1a1a] border border-green-500/30 rounded-lg p-2 text-xs text-green-300 font-mono">
                            {genResult}
                        </div>
                    )}
                </div>
            )}

            {/* Output Handle */}
            <Handle
                type="source"
                position={Position.Right}
                style={{
                    width: '10px',
                    height: '10px',
                    background: '#f59e0b',
                    border: '1px solid #fff',
                    right: '-5px'
                }}
                title="Fine-tuned Output"
            />
        </div>
    );
}
