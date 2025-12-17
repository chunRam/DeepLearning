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
        <div className="bg-[#2b2b2b] border border-[#3d3d3d] rounded-lg shadow-xl w-[420px] overflow-hidden flex flex-col transition-transform hover:scale-[1.01]">
            {/* Header - Uniform Dark Grey with Indicator */}
            <div className="bg-[#363636] px-3 py-2 flex justify-between items-center border-b border-[#3d3d3d]">
                <div className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-blue-500 shadow-sm shadow-blue-500/50"></span>
                    <span className="text-sm font-bold text-gray-200">Text Renderer</span>
                </div>
                <i className="fa-solid fa-eye text-gray-500 text-xs"></i>
            </div>

            <div className="p-0 relative flex flex-col">
                <Handle type="target" position={Position.Left} style={{ top: '50%', width: '10px', height: '10px', background: '#dede2e', border: '1px solid #fff', left: '-5px' }} />

                <div
                    className="bg-[#111] text-white p-4 text-sm font-serif leading-relaxed h-[300px] overflow-y-auto scrollbar-thin scrollbar-thumb-gray-700 scrollbar-track-transparent"
                    style={{ color: '#ffffff' }}
                >
                    {content}
                </div>

                <div className="p-2 bg-[#222] border-t border-[#3d3d3d] text-[10px] text-gray-500 text-center font-mono uppercase tracking-wider">
                    Output Visualizer
                </div>
                <Handle type="source" position={Position.Right} style={{ top: '50%', width: '10px', height: '10px', background: '#dede2e', border: '1px solid #fff', right: '-5px' }} title="Output Context" />
            </div>
        </div>
    );
}
