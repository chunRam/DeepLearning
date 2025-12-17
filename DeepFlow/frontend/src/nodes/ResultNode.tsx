import { Handle, Position, useReactFlow } from '@xyflow/react';
import { useState, useEffect } from 'react';

export default function ResultNode({ id }: { id: string }) {
    const [content, setContent] = useState<string>("Waiting for generation...");
    const { updateNodeData } = useReactFlow();

    useEffect(() => {
        const handleEvent = (event: Event) => {
            const customEvent = event as CustomEvent;
            if (customEvent.detail && customEvent.detail.content) {
                const newContent = customEvent.detail.content;
                setContent(newContent);
                // Update node data so connected nodes can read it
                updateNodeData(id, { value: newContent });
            }
        };
        window.addEventListener('llm-generated', handleEvent);
        return () => window.removeEventListener('llm-generated', handleEvent);
    }, [id, updateNodeData]);

    return (
        <div className="bg-[#2b2b2b] border-2 border-[#3d3d3d] rounded-xl shadow-2xl w-[440px] overflow-hidden flex flex-col transition-all hover:border-blue-500/30">
            {/* Header - Uniform Dark Grey with Indicator */}
            <div className="bg-[#363636] px-3 py-1.5 flex justify-between items-center border-b border-[#3d3d3d]">
                <div className="flex items-center gap-2">
                    <span className="text-xs">🖼️</span>
                    <span className="text-xs font-bold text-gray-200">Text Renderer</span>
                </div>
                <span className="text-[10px] text-gray-500">👁</span>
            </div>

            <div className="p-0 relative flex flex-col">
                <Handle type="target" position={Position.Left} style={{ top: '50%', width: '10px', height: '10px', background: '#dede2e', border: '1px solid #fff', left: '-5px' }} />

                <div
                    className="bg-gradient-to-br from-[#111] to-[#0a0a0a] text-white p-5 text-base font-sans leading-relaxed h-[320px] overflow-y-auto scrollbar-thin scrollbar-thumb-blue-500/50 scrollbar-track-[#0a0a0a] hover:scrollbar-thumb-blue-500"
                    style={{ color: '#f0f0f0' }}
                >
                    {content}
                </div>

                <div className="px-4 py-2.5 bg-gradient-to-r from-[#222] to-[#1a1a1a] border-t border-[#3d3d3d] flex items-center justify-center gap-2">
                    <span className="w-1.5 h-1.5 rounded-full bg-blue-500 shadow-sm shadow-blue-500/50"></span>
                    <span className="text-xs text-gray-300 font-mono tracking-wide">Output Stream</span>
                </div>
                <Handle type="source" position={Position.Right} style={{ top: '50%', width: '10px', height: '10px', background: '#dede2e', border: '1px solid #fff', right: '-5px' }} title="Output Context" />
            </div>
        </div>
    );
}
