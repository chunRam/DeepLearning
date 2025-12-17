import { Handle, Position, type NodeProps, useReactFlow } from '@xyflow/react';
import { useState, useCallback } from 'react';

export default function PromptNode({ id, data }: NodeProps) {
    const { updateNodeData } = useReactFlow();
    const [text, setText] = useState<string>((data.value as string) || "");

    const handleChange = useCallback((evt: React.ChangeEvent<HTMLTextAreaElement>) => {
        const newVal = evt.target.value;
        setText(newVal);
        updateNodeData(id, { value: newVal });
    }, [id, updateNodeData]);

    return (
        <div className="bg-[#2b2b2b] border-2 border-[#3d3d3d] rounded-xl shadow-2xl w-[380px] overflow-hidden flex flex-col hover:border-green-500/30 transition-all">
            {/* Header - Uniform Dark Grey with Indicator */}
            <div className="bg-[#363636] px-3 py-1.5 flex justify-between items-center border-b border-[#3d3d3d]">
                <div className="flex items-center gap-2">
                    <span className="text-xs">📝</span>
                    <span className="text-xs font-bold text-gray-200">{data.label as string || "Prompt"}</span>
                </div>
                <span className="w-2 h-2 rounded-full bg-green-500"></span>
            </div>

            {/* Body */}
            <div className="p-4 flex flex-col gap-3">
                <div className="text-xs text-gray-100 font-bold tracking-wider uppercase">Text Input</div>
                <textarea
                    className="w-full bg-[#1a1a1a] border-2 border-[#3d3d3d] text-sm text-white p-3 rounded-lg h-28 resize-y focus:outline-none focus:border-green-500 focus:ring-2 focus:ring-green-500/20 font-mono leading-relaxed transition-all"
                    style={{ color: '#ffffff' }}
                    value={text}
                    onChange={handleChange}
                    placeholder="Enter your prompt here..."
                />
            </div>

            {/* Handle - Yellow for Text */}
            <Handle
                type="source"
                position={Position.Right}
                style={{ width: '10px', height: '10px', background: '#dede2e', border: '1px solid #fff', right: '-5px' }}
            />
        </div>
    );
}
