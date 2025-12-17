import { Handle, Position, type NodeProps } from '@xyflow/react';
import { useState, useEffect } from 'react';

interface ModelInfo {
    status: string;
    model_name?: string;
    device?: string;
    parameters?: number;
    parameters_readable?: string;
}

interface AvailableModel {
    id: string;
    name: string;
    description: string;
    parameters: string;
    recommended: boolean;
}

export default function LocalLLMNode({ id: _id, data: _data }: NodeProps) {
    const [prompt, setPrompt] = useState<string>("The meaning of life is");
    const [loading, setLoading] = useState(false);
    const [modelLoading, setModelLoading] = useState(false);
    const [modelInfo, setModelInfo] = useState<ModelInfo | null>(null);
    const [availableModels, setAvailableModels] = useState<AvailableModel[]>([]);
    const [selectedModel, setSelectedModel] = useState("gpt2");
    const [result, setResult] = useState<string>("");
    
    // Parameters
    const [temperature, setTemperature] = useState(0.7);
    const [topP, setTopP] = useState(0.9);
    const [topK, setTopK] = useState(50);
    const [maxTokens, setMaxTokens] = useState(30);

    // Fetch model status and available models on mount
    useEffect(() => {
        fetchModelStatus();
        fetchAvailableModels();
    }, []);

    const fetchModelStatus = async () => {
        try {
            const res = await fetch('http://localhost:8000/local/status');
            const data = await res.json();
            setModelInfo(data);
        } catch (e) {
            console.error('Failed to fetch model status:', e);
        }
    };

    const fetchAvailableModels = async () => {
        try {
            const res = await fetch('http://localhost:8000/local/models');
            const data = await res.json();
            setAvailableModels(data.models || []);
        } catch (e) {
            console.error('Failed to fetch models:', e);
        }
    };

    const loadModel = async () => {
        setModelLoading(true);
        try {
            const res = await fetch('http://localhost:8000/local/load', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ model_name: selectedModel })
            });
            const data = await res.json();
            setModelInfo(data);
        } catch (e) {
            console.error('Failed to load model:', e);
        } finally {
            setModelLoading(false);
        }
    };

    const generateText = async () => {
        setLoading(true);
        setResult("");
        
        try {
            const res = await fetch('http://localhost:8000/local/generate', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    prompt: prompt,
                    max_new_tokens: maxTokens,
                    temperature: temperature,
                    top_p: topP,
                    top_k: topK,
                    do_sample: temperature > 0
                })
            });
            
            const data = await res.json();
            
            if (data.error) {
                setResult(`Error: ${data.error}`);
                return;
            }
            
            setResult(data.generated_text || "");
            
            // Dispatch events for visualization nodes
            window.dispatchEvent(new CustomEvent('attention-update', {
                detail: { attention: data.attention }
            }));
            
            window.dispatchEvent(new CustomEvent('token-prob-update', {
                detail: { token_probabilities: data.token_probabilities }
            }));
            
            // Also send to result node
            window.dispatchEvent(new CustomEvent('llm-generated', {
                detail: { content: data.generated_text }
            }));
            
        } catch (e) {
            setResult(`Error: ${e}`);
        } finally {
            setLoading(false);
        }
    };

    const getStatusColor = () => {
        if (modelLoading) return 'bg-yellow-500';
        if (modelInfo?.status === 'loaded') return 'bg-green-500';
        return 'bg-gray-500';
    };

    const getStatusText = () => {
        if (modelLoading) return 'Loading...';
        if (modelInfo?.status === 'loaded') return modelInfo.model_name || 'Loaded';
        if (modelInfo?.status === 'no_model') return 'No Model';
        return 'Unknown';
    };

    return (
        <div className="bg-[#2b2b2b] border-2 border-[#3d3d3d] rounded-xl shadow-2xl w-[420px] overflow-hidden flex flex-col hover:border-emerald-500/30 transition-all">
            {/* Header */}
            <div className="bg-[#363636] px-3 py-1.5 flex justify-between items-center border-b border-[#3d3d3d]">
                <div className="flex items-center gap-2">
                    <span className="text-xs">🤖</span>
                    <span className="text-xs font-bold text-gray-200">Local Checkpoint</span>
                </div>
                <div className="flex items-center gap-2">
                    <span className={`w-2 h-2 rounded-full ${getStatusColor()}`}></span>
                    <span className="text-[10px] text-gray-400">{getStatusText()}</span>
                </div>
            </div>

            {/* Model Selection */}
            <div className="bg-gradient-to-br from-[#1e1e1e] to-[#151515] p-4 border-b border-[#2a2a2a]">
                <div className="flex flex-col gap-3">
                    <div className="flex items-center gap-2">
                        <select
                            value={selectedModel}
                            onChange={(e) => setSelectedModel(e.target.value)}
                            className="flex-1 bg-[#1a1a1a] border-2 border-[#3d3d3d] text-sm text-white p-2 rounded-lg focus:outline-none focus:border-emerald-500"
                        >
                            {availableModels.map((m) => (
                                <option key={m.id} value={m.id}>
                                    {m.name} {m.recommended && '⭐'}
                                </option>
                            ))}
                        </select>
                        <button
                            onClick={loadModel}
                            disabled={modelLoading}
                            className="bg-emerald-600 hover:bg-emerald-500 disabled:bg-gray-600 text-white text-xs font-bold px-4 py-2 rounded-lg transition-all"
                        >
                            {modelLoading ? '⏳' : '📥 Load'}
                        </button>
                    </div>
                    
                    {modelInfo?.status === 'loaded' && (
                        <div className="flex items-center gap-2 text-xs text-gray-400">
                            <span className="bg-[#111] px-2 py-1 rounded">📊 {modelInfo.parameters_readable}</span>
                            <span className="bg-[#111] px-2 py-1 rounded">🖥️ {modelInfo.device?.toUpperCase()}</span>
                        </div>
                    )}
                </div>
            </div>

            {/* Prompt Input */}
            <div className="p-4 flex flex-col gap-3">
                <div className="text-xs text-gray-100 font-bold tracking-wide">Input Prompt</div>
                <textarea
                    value={prompt}
                    onChange={(e) => setPrompt(e.target.value)}
                    className="w-full bg-[#1a1a1a] border-2 border-[#3d3d3d] text-sm text-white p-3 rounded-lg h-20 resize-y focus:outline-none focus:border-emerald-500 font-mono"
                    placeholder="Enter your prompt..."
                />
            </div>

            {/* Parameters */}
            <div className="bg-gradient-to-br from-[#1e1e1e] to-[#151515] p-4 flex flex-col gap-3 border-t border-b border-[#2a2a2a]">
                {/* Temperature */}
                <div className="flex flex-col gap-2 bg-[#1a1a1a]/50 p-3 rounded-lg border border-[#2a2a2a]">
                    <div className="flex justify-between items-center">
                        <span className="text-xs font-bold text-gray-100">Temperature</span>
                        <span className="text-xs font-mono text-emerald-200 bg-emerald-900/40 px-2.5 py-1 rounded-md border border-emerald-500/40">{temperature.toFixed(1)}</span>
                    </div>
                    <input
                        type="range" min="0" max="2" step="0.1"
                        value={temperature}
                        onChange={(e) => setTemperature(parseFloat(e.target.value))}
                        className="w-full h-2 bg-gray-700 rounded-full appearance-none cursor-pointer accent-emerald-500"
                    />
                </div>

                {/* Max Tokens */}
                <div className="flex flex-col gap-2 bg-[#1a1a1a]/50 p-3 rounded-lg border border-[#2a2a2a]">
                    <div className="flex justify-between items-center">
                        <span className="text-xs font-bold text-gray-100">Max Tokens</span>
                        <span className="text-xs font-mono text-emerald-200 bg-emerald-900/40 px-2.5 py-1 rounded-md border border-emerald-500/40">{maxTokens}</span>
                    </div>
                    <input
                        type="range" min="10" max="100" step="5"
                        value={maxTokens}
                        onChange={(e) => setMaxTokens(parseInt(e.target.value))}
                        className="w-full h-2 bg-gray-700 rounded-full appearance-none cursor-pointer accent-emerald-500"
                    />
                </div>

                {/* Top-P & Top-K in row */}
                <div className="flex gap-3">
                    <div className="flex-1 bg-[#1a1a1a]/50 p-2 rounded-lg border border-[#2a2a2a]">
                        <div className="flex justify-between items-center mb-1">
                            <span className="text-[10px] font-bold text-gray-300">Top-P</span>
                            <span className="text-[10px] font-mono text-purple-300">{topP.toFixed(1)}</span>
                        </div>
                        <input
                            type="range" min="0" max="1" step="0.1"
                            value={topP}
                            onChange={(e) => setTopP(parseFloat(e.target.value))}
                            className="w-full h-1.5 bg-gray-700 rounded-full appearance-none cursor-pointer accent-purple-500"
                        />
                    </div>
                    <div className="flex-1 bg-[#1a1a1a]/50 p-2 rounded-lg border border-[#2a2a2a]">
                        <div className="flex justify-between items-center mb-1">
                            <span className="text-[10px] font-bold text-gray-300">Top-K</span>
                            <span className="text-[10px] font-mono text-blue-300">{topK}</span>
                        </div>
                        <input
                            type="range" min="1" max="100" step="1"
                            value={topK}
                            onChange={(e) => setTopK(parseInt(e.target.value))}
                            className="w-full h-1.5 bg-gray-700 rounded-full appearance-none cursor-pointer accent-blue-500"
                        />
                    </div>
                </div>
            </div>

            {/* Generate Button */}
            <div className="p-4">
                <button
                    onClick={generateText}
                    disabled={loading || modelInfo?.status !== 'loaded'}
                    className={`
                        w-full py-3 rounded-lg font-bold text-sm transition-all flex items-center justify-center gap-2
                        ${loading || modelInfo?.status !== 'loaded'
                            ? 'bg-gray-700 text-gray-500 cursor-not-allowed'
                            : 'bg-gradient-to-r from-emerald-600 to-emerald-500 hover:from-emerald-500 hover:to-emerald-400 text-white shadow-lg shadow-emerald-500/30 hover:shadow-emerald-500/50'
                        }
                    `}
                >
                    {loading ? (
                        <>
                            <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                            <span>Generating...</span>
                        </>
                    ) : (
                        <>
                            <span>🚀</span>
                            <span>Generate with Analysis</span>
                        </>
                    )}
                </button>
            </div>

            {/* Result Preview */}
            {result && (
                <div className="px-4 pb-4">
                    <div className="bg-gradient-to-br from-[#1a1a1a] to-[#0f0f0f] border-2 border-emerald-500/30 rounded-lg p-3 max-h-32 overflow-y-auto scrollbar-thin">
                        <div className="text-xs text-emerald-300 font-mono whitespace-pre-wrap">
                            {result}
                        </div>
                    </div>
                </div>
            )}

            {/* Output Handles */}
            <Handle
                type="source"
                position={Position.Right}
                id="text-output"
                style={{
                    top: '30%',
                    width: '10px',
                    height: '10px',
                    background: '#dede2e',
                    border: '1px solid #fff',
                    right: '-5px'
                }}
                title="Text Output"
            />
            <Handle
                type="source"
                position={Position.Right}
                id="attention-output"
                style={{
                    top: '50%',
                    width: '10px',
                    height: '10px',
                    background: '#ec4899',
                    border: '1px solid #fff',
                    right: '-5px'
                }}
                title="Attention Output"
            />
            <Handle
                type="source"
                position={Position.Right}
                id="prob-output"
                style={{
                    top: '70%',
                    width: '10px',
                    height: '10px',
                    background: '#06b6d4',
                    border: '1px solid #fff',
                    right: '-5px'
                }}
                title="Probability Output"
            />
        </div>
    );
}
