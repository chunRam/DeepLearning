import { Handle, Position, type NodeProps, useReactFlow } from '@xyflow/react';
import { useState, useEffect } from 'react';

export default function ContextNode({ id, data }: NodeProps) {
    const { updateNodeData } = useReactFlow();

    // Initial State: System + Greeting
    const [history, setHistory] = useState<{ role: string, content: string }[]>([
        { role: 'system', content: 'You are a helpful AI assistant.' },
        { role: 'assistant', content: 'Ready to help! Connect me to the LLM.' }
    ]);

    const [tokenCount, setTokenCount] = useState(0);
    const maxTokens = 8192; // Gemini 2.0 has large context

    // Calculate approximate tokens
    useEffect(() => {
        const text = history.map(m => m.content).join(" ");
        setTokenCount(Math.ceil(text.length / 3)); // Very rough char count approx
        updateNodeData(id, { value: history }); // Expose history to graph
    }, [history, id, updateNodeData]);

    useEffect(() => {
        const handleUpdate = (event: Event) => {
            const customEvent = event as CustomEvent;
            if (customEvent.detail) {
                const { role, content, action } = customEvent.detail;

                if (action === 'append') {
                    setHistory(prev => [...prev, { role, content }]);
                } else if (action === 'clear') {
                    setHistory([]);
                }
            }
        };

        window.addEventListener('update-context', handleUpdate);
        return () => window.removeEventListener('update-context', handleUpdate);
    }, []);

    const usagePercent = Math.min(100, (tokenCount / maxTokens) * 100);

    return (
        <div className="bg-[#2b2b2b] border-2 border-[#3d3d3d] rounded-xl shadow-2xl w-[340px] overflow-hidden flex flex-col hover:border-orange-500/30 transition-all">
            {/* Header - Uniform Dark Grey with Indicator */}
            <div className="bg-[#363636] px-3 py-1.5 flex justify-between items-center border-b border-[#3d3d3d]">
                <div className="flex items-center gap-2">
                    <span className="text-xs">📚</span>
                    <span className="text-xs font-bold text-gray-200">Context Buffer</span>
                </div>
                <span className="w-2 h-2 rounded-full bg-orange-500"></span>
            </div>

            <div className="p-4 flex flex-col gap-4 relative">
                {/* Visual History Window */}
                <div className="bg-gradient-to-br from-[#1a1a1a] to-[#0f0f0f] border-2 border-[#3d3d3d] rounded-lg p-3 text-xs text-gray-300 font-mono h-48 overflow-y-auto scrollbar-thin scrollbar-thumb-orange-500/50 scrollbar-track-[#111] hover:scrollbar-thumb-orange-500 shadow-inner">
                    {history.map((msg, idx) => (
                        <div key={idx} className="mb-2.5 border-b border-[#333]/50 pb-2.5 last:border-0 animate-fadeIn">
                            <span className="text-blue-300 font-bold uppercase mr-2 px-2 py-1 bg-blue-900/40 rounded border border-blue-500/40 text-[11px]">[{msg.role}]</span>
                            <span className="text-gray-100">{msg.content.substring(0, 50)}{msg.content.length > 50 ? "..." : ""}</span>
                        </div>
                    ))}
                    <div className="text-gray-400 italic mt-2 flex items-center gap-2 text-xs">
                        <span className="w-1.5 h-1.5 rounded-full bg-orange-500 animate-pulse shadow-sm shadow-orange-500/50"></span>
                        waiting for new input...
                    </div>
                </div>

                {/* Token Usage Bar */}
                <div className="space-y-2">
                    <div className="flex justify-between text-xs text-gray-100 font-bold tracking-wider">
                        <span>Token Usage</span>
                        <span className="text-orange-300 font-mono">{tokenCount} <span className="text-gray-400">/</span> {maxTokens}</span>
                    </div>
                    <div className="w-full bg-gradient-to-r from-[#111] to-[#0a0a0a] h-3 rounded-full overflow-hidden border-2 border-[#333] shadow-inner">
                        <div
                            className="bg-gradient-to-r from-orange-600 to-orange-400 h-full transition-all duration-500 shadow-lg shadow-orange-500/50 relative"
                            style={{ width: `${usagePercent}%` }}
                        >
                            <div className="absolute inset-0 bg-white/20 animate-pulse"></div>
                        </div>
                    </div>
                </div>

                {/* Output visual representation */}
                <div className="text-xs text-gray-200 text-center flex items-center justify-center gap-2 bg-gradient-to-r from-[#1a1a1a] to-[#151515] rounded-lg px-4 py-2 border border-[#2a2a2a]">
                    <span className="w-2 h-2 rounded-full bg-orange-500 shadow-md shadow-orange-500/60 animate-pulse"></span>
                    <span className="font-mono">Buffering <span className="text-orange-300 font-bold text-sm">{history.length}</span> <span className="text-gray-400">msgs</span></span>
                </div>

                <Handle type="source" position={Position.Right} style={{ width: '10px', height: '10px', background: '#d84315', border: '1px solid #fff', right: '-5px' }} title="Context Output" />
            </div>
        </div>
    );
}
