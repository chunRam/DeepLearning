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
        <div className="bg-[#2b2b2b] border border-[#3d3d3d] rounded-lg shadow-xl w-[320px] overflow-hidden flex flex-col">
            {/* Header - Uniform Dark Grey with Indicator */}
            <div className="bg-[#363636] px-3 py-2 flex justify-between items-center border-b border-[#3d3d3d]">
                <div className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-orange-500 shadow-sm shadow-orange-500/50"></span>
                    <span className="text-sm font-bold text-gray-200">Context Buffer</span>
                </div>
                <span className="text-[10px] text-gray-500 font-mono opacity-80">History</span>
            </div>

            <div className="p-3 flex flex-col gap-3 relative">
                {/* Visual History Window */}
                <div className="bg-[#1a1a1a] border border-[#3d3d3d] rounded p-2 text-[10px] text-gray-400 font-mono h-32 overflow-y-auto scrollbar-thin scrollbar-thumb-gray-600">
                    {history.map((msg, idx) => (
                        <div key={idx} className="mb-1 border-b border-[#333] pb-1 last:border-0">
                            <span className="text-blue-400 font-bold uppercase mr-1">[{msg.role}]</span>
                            <span className="text-gray-300">{msg.content.substring(0, 50)}{msg.content.length > 50 ? "..." : ""}</span>
                        </div>
                    ))}
                    <div className="text-gray-600 italic mt-2">... waiting for new input ...</div>
                </div>

                {/* Token Usage Bar */}
                <div className="space-y-1">
                    <div className="flex justify-between text-[10px] text-gray-400 font-bold">
                        <span>TOKEN USAGE</span>
                        <span>{tokenCount} / {maxTokens}</span>
                    </div>
                    <div className="w-full bg-[#111] h-2 rounded-full overflow-hidden border border-[#333]">
                        <div
                            className="bg-orange-500 h-full transition-all duration-500"
                            style={{ width: `${usagePercent}%` }}
                        ></div>
                    </div>
                </div>

                {/* Output visual representation */}
                <div className="text-[10px] text-gray-500 text-center mt-1">
                    Injecting {history.length} messages
                </div>

                <Handle type="source" position={Position.Right} style={{ width: '10px', height: '10px', background: '#d84315', border: '1px solid #fff', right: '-5px' }} title="Context Output" />
            </div>
        </div>
    );
}
