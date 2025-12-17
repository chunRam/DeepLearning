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
        <div className="bg-[#2b2b2b] border border-[#3d3d3d] rounded-lg shadow-xl w-[360px] overflow-hidden flex flex-col">
            {/* Header - Uniform Dark Grey with Indicator */}
            <div className="bg-[#363636] px-3 py-2 flex justify-between items-center border-b border-[#3d3d3d]">
                <div className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-green-500 shadow-sm shadow-green-500/50"></span>
                    <span className="text-sm font-bold text-gray-200">{data.label as string || "Prompt"}</span>
                </div>
                <div className="text-[10px] text-gray-500 font-mono">ID: {id}</div>
            </div>

            {/* Body */}
            <div className="p-3 flex flex-col gap-2">
                <div className="text-[10px] text-gray-400 font-bold tracking-wider">TEXT INPUT</div>
                <textarea
                    className="w-full bg-[#1a1a1a] border border-[#3d3d3d] text-xs text-white p-2 rounded h-24 resize-y focus:outline-none focus:border-[#2e7d32] font-mono leading-relaxed"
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
