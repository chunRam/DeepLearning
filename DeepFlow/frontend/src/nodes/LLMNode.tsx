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
        <div className="bg-[#2b2b2b] border border-[#3d3d3d] rounded-lg shadow-xl w-[380px] overflow-hidden flex flex-col transition-all duration-300">
            {/* Header - Uniform Dark Grey with Indicator */}
            <div className="bg-[#363636] px-3 py-2 flex justify-between items-center border-b border-[#3d3d3d]">
                <div className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-purple-500 shadow-sm shadow-purple-500/50"></span>
                    <span className="text-sm font-bold text-gray-200">LLM Sampler</span>
                </div>
            </div>

            {/* Parameter Controls Area */}
            <div className="bg-[#1e1e1e] p-4 flex flex-col gap-3">
                {/* Temperature */}
                <div className="flex flex-col gap-1">
                    <div className="flex justify-between items-center">
                        <span className="text-[10px] font-bold text-gray-400 tracking-wider">TEMPERATURE</span>
                        <span className="text-[10px] font-mono text-blue-300 bg-blue-900/30 px-1.5 py-0.5 rounded border border-blue-500/30">{temperature.toFixed(1)}</span>
                    </div>
                    <input
                        type="range" min="0" max="2" step="0.1"
                        value={temperature}
                        onChange={(e) => setTemperature(parseFloat(e.target.value))}
                        className="w-full h-1.5 bg-gray-700 rounded-full appearance-none cursor-pointer accent-blue-500 hover:accent-blue-400 transition-colors"
                    />
                </div>

                {/* Top P */}
                <div className="flex flex-col gap-1">
                    <div className="flex justify-between items-center">
                        <span className="text-[10px] font-bold text-gray-400 tracking-wider">TOP P</span>
                        <span className="text-[10px] font-mono text-purple-300 bg-purple-900/30 px-1.5 py-0.5 rounded border border-purple-500/30">{topP.toFixed(1)}</span>
                    </div>
                    <input
                        type="range" min="0" max="1" step="0.1"
                        value={topP}
                        onChange={(e) => setTopP(parseFloat(e.target.value))}
                        className="w-full h-1.5 bg-gray-700 rounded-full appearance-none cursor-pointer accent-purple-500 hover:accent-purple-400 transition-colors"
                    />
                </div>

                {/* Top K */}
                <div className="flex flex-col gap-1">
                    <div className="flex justify-between items-center">
                        <span className="text-[10px] font-bold text-gray-400 tracking-wider">TOP K</span>
                        <span className="text-[10px] font-mono text-green-300 bg-green-900/30 px-1.5 py-0.5 rounded border border-green-500/30">{topK}</span>
                    </div>
                    <input
                        type="range" min="1" max="100" step="1"
                        value={topK}
                        onChange={(e) => setTopK(parseInt(e.target.value))}
                        className="w-full h-1.5 bg-gray-700 rounded-full appearance-none cursor-pointer accent-green-500 hover:accent-green-400 transition-colors"
                    />
                </div>
            </div>

            <div className="p-4 flex flex-col gap-4 relative">
                {/* Inputs */}
                <div className="group">
                    <div className="text-[10px] text-gray-500 font-bold tracking-wider mb-1.5 flex justify-between">
                        <span>MODEL</span>
                        <i className="fa-solid fa-microchip text-gray-600 group-hover:text-purple-500 transition-colors"></i>
                    </div>
                    <div
                        className="bg-[#151515] border border-[#333] text-xs text-gray-300 p-2.5 rounded font-mono truncate shadow-inner group-hover:border-purple-500/30 transition-colors"
                    >
                        Gemini 2.0 Flash (Free)
                    </div>
                </div>

                <button
                    onClick={handleQueuePrompt}
                    disabled={loading}
                    className={`
                            relative w-full text-xs font-bold py-2.5 rounded transition-all duration-300
                            flex justify-center items-center gap-2 overflow-hidden
                            ${loading
                            ? 'bg-gray-800 text-gray-500 cursor-not-allowed border border-gray-700'
                            : 'bg-gradient-to-r from-[#2b2b2b] to-[#323232] hover:from-[#323232] hover:to-[#3a3a3a] text-gray-200 border border-[#444] hover:border-purple-500/50 hover:shadow-[0_0_15px_rgba(168,85,247,0.15)] active:scale-[0.98]'
                        }
                        `}
                >
                    {loading ? (
                        <>
                            <i className="fa-solid fa-circle-notch fa-spin text-purple-500"></i>
                            <span>GENERATING...</span>
                        </>
                    ) : (
                        <>
                            <i className="fa-solid fa-play text-[10px] text-purple-400"></i>
                            <span>QUEUE PROMPT</span>
                        </>
                    )}
                    {/* Loading Progress Bar/Effect optional */}
                    {loading && (
                        <div className="absolute bottom-0 left-0 h-[2px] bg-purple-500 w-full animate-pulse"></div>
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

