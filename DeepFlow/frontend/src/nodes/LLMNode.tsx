import { Handle, Position, useReactFlow } from '@xyflow/react';
import { useState } from 'react';

export default function LLMNode({ id }: { id: string }) {
    const [loading, setLoading] = useState(false);
    const [temperature, setTemperature] = useState(0.7);
    const [topP, setTopP] = useState(1.0);
    const [topK, setTopK] = useState(40);
    const { getEdges, getNode } = useReactFlow();

    const handleQueuePrompt = async () => {
        setLoading(true);
        try {
            // 1. Get Edges connected to this node
            const edges = getEdges();
            const connectedEdges = edges.filter(e => e.target === id);

            // 2. Resolve Inputs based on Handle ID
            let systemPrompt = "You are a helpful assistant.";
            let userPrompt = "Hello!";

            connectedEdges.forEach(edge => {
                const sourceNode = getNode(edge.source);
                if (!sourceNode) return;

                // sourceNode.data.value has the text from PromptNode
                // For ResultNode, it also puts value in data.value
                const text = sourceNode.data.value as string;

                if (edge.targetHandle === 'system-input') {
                    systemPrompt = text || systemPrompt;
                }
                if (edge.targetHandle === 'user-input') {
                    userPrompt = text || userPrompt;
                }
            });

            // Check for Context Node connection
            const contextEdge = edges.find(e => e.target === id && e.targetHandle === 'context-input');

            let messages: { role: string, content: string }[] = [];

            if (contextEdge) {
                const sourceNode = getNode(contextEdge.source);
                if (sourceNode && sourceNode.data && Array.isArray(sourceNode.data.value)) {
                    messages = [...(sourceNode.data.value as { role: string, content: string }[])];
                }

                // If using context, we treat local user_prompt as the NEW message to append
                if (userPrompt.trim()) {
                    const newUserMsg = { role: 'user', content: userPrompt };
                    messages.push(newUserMsg);
                    // Update the Visual Context Node
                    window.dispatchEvent(new CustomEvent('update-context', {
                        detail: { action: 'append', role: 'user', content: userPrompt }
                    }));
                }
            } else {
                // Legacy / No Context Mode
                if (systemPrompt) messages.push({ role: 'system', content: systemPrompt });
                if (userPrompt) messages.push({ role: 'user', content: userPrompt });
            }

            // Start Generation (Streaming)
            const response = await fetch('http://localhost:8000/generate', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    messages: messages, // Send full history
                    model: "google/gemini-2.0-flash-exp:free",
                    temperature: temperature,
                    top_p: topP,
                    top_k: topK
                })
            });

            if (!response.body) throw new Error("No response body");

            const reader = response.body.getReader();
            const decoder = new TextDecoder();
            let fullContent = "";

            // Dispatch start event
            window.dispatchEvent(new CustomEvent('llm-generated', { detail: { content: "" } }));

            while (true) {
                const { done, value } = await reader.read();
                if (done) break;

                const chunk = decoder.decode(value);
                const lines = chunk.split('\n');

                for (const line of lines) {
                    if (line.startsWith('data: ')) {
                        const dataStr = line.slice(6);
                        if (dataStr === '[DONE]') {
                            // Generation Complete. If using context, append the AI response
                            if (contextEdge) {
                                window.dispatchEvent(new CustomEvent('update-context', {
                                    detail: { action: 'append', role: 'assistant', content: fullContent }
                                }));
                            }
                            break;
                        }

                        try {
                            const data = JSON.parse(dataStr);
                            if (data.content) {
                                fullContent += data.content;
                                // Dispatch update event
                                window.dispatchEvent(new CustomEvent('llm-generated', { detail: { content: fullContent } }));
                            } else if (data.error) {
                                console.error("Server Error:", data.error);
                                fullContent += "\n\n[Error: " + data.error + "]";
                                window.dispatchEvent(new CustomEvent('llm-generated', { detail: { content: fullContent } }));
                            }
                        } catch (e) {
                            console.error("Error parsing stream chunk", e);
                        }
                    }
                }
            }

        } catch (error) {
            console.error("Error generating text:", error);
            const event = new CustomEvent('llm-generated', { detail: { content: "Error: " + String(error) } });
            window.dispatchEvent(event);
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="bg-[#2b2b2b] border-2 border-[#3d3d3d] rounded-xl shadow-2xl w-[400px] overflow-hidden flex flex-col transition-all duration-300 hover:border-purple-500/30">
            {/* Header - Uniform Dark Grey with Indicator */}
            <div className="bg-[#363636] px-3 py-1.5 flex justify-between items-center border-b border-[#3d3d3d]">
                <div className="flex items-center gap-2">
                    <span className="text-xs">⚡</span>
                    <span className="text-xs font-bold text-gray-200">LLM Sampler</span>
                </div>
                <span className="text-[10px] text-gray-500">⚙️</span>
            </div>

            {/* Parameter Controls Area */}
            <div className="bg-gradient-to-br from-[#1e1e1e] to-[#151515] p-4 flex flex-col gap-3 backdrop-blur-sm border-b border-[#2a2a2a]">
                {/* Temperature */}
                <div className="flex flex-col gap-2 bg-[#1a1a1a]/50 p-3 rounded-lg border border-[#2a2a2a] hover:border-blue-500/30 transition-all group">
                    <div className="flex justify-between items-center">
                        <span className="text-xs font-bold text-gray-100 tracking-wide group-hover:text-blue-300 transition-colors">Temperature</span>
                        <span className="text-xs font-mono text-blue-200 bg-blue-900/40 px-2.5 py-1 rounded-md border border-blue-500/40 shadow-sm shadow-blue-500/20">{temperature.toFixed(1)}</span>
                    </div>
                    <input
                        type="range" min="0" max="2" step="0.1"
                        value={temperature}
                        onChange={(e) => setTemperature(parseFloat(e.target.value))}
                        className="w-full h-2 bg-gradient-to-r from-blue-900/30 to-blue-700/30 rounded-full appearance-none cursor-pointer accent-blue-500 hover:accent-blue-400 transition-colors border border-blue-500/20"
                        style={{
                            background: `linear-gradient(to right, rgb(59 130 246 / 0.5) 0%, rgb(59 130 246 / 0.5) ${(temperature / 2) * 100}%, rgb(55 65 81) ${(temperature / 2) * 100}%, rgb(55 65 81) 100%)`
                        }}
                    />
                </div>

                {/* Top P */}
                <div className="flex flex-col gap-2 bg-[#1a1a1a]/50 p-3 rounded-lg border border-[#2a2a2a] hover:border-purple-500/30 transition-all group">
                    <div className="flex justify-between items-center">
                        <span className="text-xs font-bold text-gray-100 tracking-wide group-hover:text-purple-300 transition-colors">Top P</span>
                        <span className="text-xs font-mono text-purple-200 bg-purple-900/40 px-2.5 py-1 rounded-md border border-purple-500/40 shadow-sm shadow-purple-500/20">{topP.toFixed(1)}</span>
                    </div>
                    <input
                        type="range" min="0" max="1" step="0.1"
                        value={topP}
                        onChange={(e) => setTopP(parseFloat(e.target.value))}
                        className="w-full h-2 bg-gradient-to-r from-purple-900/30 to-purple-700/30 rounded-full appearance-none cursor-pointer accent-purple-500 hover:accent-purple-400 transition-colors border border-purple-500/20"
                        style={{
                            background: `linear-gradient(to right, rgb(168 85 247 / 0.5) 0%, rgb(168 85 247 / 0.5) ${topP * 100}%, rgb(55 65 81) ${topP * 100}%, rgb(55 65 81) 100%)`
                        }}
                    />
                </div>

                {/* Top K */}
                <div className="flex flex-col gap-2 bg-[#1a1a1a]/50 p-3 rounded-lg border border-[#2a2a2a] hover:border-green-500/30 transition-all group">
                    <div className="flex justify-between items-center">
                        <span className="text-xs font-bold text-gray-100 tracking-wide group-hover:text-green-300 transition-colors">Top K</span>
                        <span className="text-xs font-mono text-green-200 bg-green-900/40 px-2.5 py-1 rounded-md border border-green-500/40 shadow-sm shadow-green-500/20">{topK}</span>
                    </div>
                    <input
                        type="range" min="1" max="100" step="1"
                        value={topK}
                        onChange={(e) => setTopK(parseInt(e.target.value))}
                        className="w-full h-2 bg-gradient-to-r from-green-900/30 to-green-700/30 rounded-full appearance-none cursor-pointer accent-green-500 hover:accent-green-400 transition-colors border border-green-500/20"
                        style={{
                            background: `linear-gradient(to right, rgb(34 197 94 / 0.5) 0%, rgb(34 197 94 / 0.5) ${topK}%, rgb(55 65 81) ${topK}%, rgb(55 65 81) 100%)`
                        }}
                    />
                </div>
            </div>

            <div className="p-4 flex flex-col gap-4 relative">
                {/* Inputs */}
                <div className="group">
                    <div className="text-xs text-gray-200 font-bold tracking-wide mb-2 flex justify-between items-center">
                        <span>Model Configuration</span>
                        <span className="text-purple-400 text-sm">●</span>
                    </div>
                    <div
                        className="bg-gradient-to-br from-[#1a1a1a] to-[#0f0f0f] border-2 border-[#333] text-sm text-gray-100 p-3.5 rounded-lg font-mono shadow-lg shadow-purple-500/10 group-hover:border-purple-500/50 group-hover:shadow-purple-500/20 transition-all backdrop-blur-sm"
                    >
                        <span className="text-purple-400 text-base">⚡</span> Gemini 2.0 Flash <span className="text-gray-400 text-xs">(Free)</span>
                    </div>
                </div>

                <button
                    onClick={handleQueuePrompt}
                    disabled={loading}
                    className={`
                            relative w-full text-xs font-bold py-3 rounded-lg transition-all duration-300
                            flex justify-center items-center gap-2 overflow-hidden
                            ${loading
                            ? 'bg-gray-800 text-gray-500 cursor-not-allowed border border-gray-700'
                            : 'bg-gradient-to-r from-purple-900/30 to-purple-800/30 hover:from-purple-800/40 hover:to-purple-700/40 text-purple-100 border-2 border-purple-500/50 hover:border-purple-400 hover:shadow-[0_0_25px_rgba(168,85,247,0.4)] active:scale-[0.98] shadow-lg shadow-purple-500/20'
                        }
                        `}
                >
                    {loading ? (
                        <>
                            <div className="w-3 h-3 border-2 border-purple-500 border-t-transparent rounded-full animate-spin"></div>
                            <span className="tracking-wider">GENERATING...</span>
                        </>
                    ) : (
                        <>
                            <span className="text-purple-400 text-sm">▶</span>
                            <span className="tracking-wider">QUEUE PROMPT</span>
                        </>
                    )}
                    {/* Loading Progress Bar/Effect */}
                    {loading && (
                        <>
                            <div className="absolute bottom-0 left-0 h-1 bg-gradient-to-r from-purple-500 to-blue-500 w-full animate-pulse"></div>
                            <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/10 to-transparent animate-shimmer"></div>
                        </>
                    )}
                </button>

                {/* Handles Positioned Specifically */}
                <Handle type="target" position={Position.Left} id="system-input" style={{ top: '30%', width: '10px', height: '10px', background: '#dede2e', border: '1px solid #fff', left: '-5px' }} title="System Prompt" />
                <Handle type="target" position={Position.Left} id="model-input" style={{ top: '50%', width: '10px', height: '10px', background: '#6b7aff', border: '1px solid #fff', left: '-5px' }} title="Model" />
                <Handle type="target" position={Position.Left} id="user-input" style={{ top: '70%', width: '10px', height: '10px', background: '#dede2e', border: '1px solid #fff', left: '-5px' }} title="User Prompt" />

                <Handle type="source" position={Position.Right} style={{ top: '50%', width: '10px', height: '10px', background: '#dede2e', border: '1px solid #fff', right: '-5px' }} />

                {/* Context Input Handle */}
                <Handle
                    type="target"
                    position={Position.Left}
                    id="context-input"
                    style={{ top: '85%', width: '10px', height: '10px', background: '#d84315', border: '1px solid #fff', left: '-5px' }}
                    title="Context Input"
                />
            </div>
        </div>
    );
}

