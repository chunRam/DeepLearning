import { Handle, Position, type NodeProps } from '@xyflow/react';
import { useState, useEffect, useRef } from 'react';

interface AttentionData {
    tokens: string[];
    global_attention: number[][];
    token_importance: number[];
    num_layers: number;
    num_heads: number;
}

export default function AttentionNode({ id: _id, data: _data }: NodeProps) {
    const [attentionData, setAttentionData] = useState<AttentionData | null>(null);
    const [isLoading] = useState(false);
    const [hoverInfo, setHoverInfo] = useState<{ row: number; col: number; value: number } | null>(null);
    const canvasRef = useRef<HTMLCanvasElement>(null);

    // Listen for attention data from LLM generation
    useEffect(() => {
        const handleAttentionUpdate = (event: Event) => {
            const customEvent = event as CustomEvent;
            if (customEvent.detail?.attention) {
                setAttentionData(customEvent.detail.attention);
            }
        };

        window.addEventListener('attention-update', handleAttentionUpdate);
        return () => window.removeEventListener('attention-update', handleAttentionUpdate);
    }, []);

    // Draw attention heatmap on canvas
    useEffect(() => {
        if (!attentionData || !canvasRef.current) return;

        const canvas = canvasRef.current;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        const matrix = attentionData.global_attention;
        const size = Math.min(matrix.length, 20); // 최대 20x20
        const cellSize = Math.floor(200 / size);

        canvas.width = cellSize * size;
        canvas.height = cellSize * size;

        // Draw heatmap
        for (let i = 0; i < size; i++) {
            for (let j = 0; j < size; j++) {
                const value = matrix[i]?.[j] || 0;
                const intensity = Math.min(1, value * 3); // Scale for visibility
                
                // Color: Purple gradient (더 높은 값 = 더 밝은 보라색)
                const r = Math.floor(88 + intensity * 80);
                const g = Math.floor(28 + intensity * 28);
                const b = Math.floor(135 + intensity * 120);
                
                ctx.fillStyle = `rgb(${r}, ${g}, ${b})`;
                ctx.fillRect(j * cellSize, i * cellSize, cellSize - 1, cellSize - 1);
            }
        }
    }, [attentionData]);

    const handleCanvasHover = (e: React.MouseEvent<HTMLCanvasElement>) => {
        if (!attentionData || !canvasRef.current) return;

        const rect = canvasRef.current.getBoundingClientRect();
        const matrix = attentionData.global_attention;
        const size = Math.min(matrix.length, 20);
        const cellSize = Math.floor(200 / size);

        const x = Math.floor((e.clientX - rect.left) / cellSize);
        const y = Math.floor((e.clientY - rect.top) / cellSize);

        if (x >= 0 && x < size && y >= 0 && y < size) {
            setHoverInfo({
                row: y,
                col: x,
                value: matrix[y]?.[x] || 0
            });
        }
    };

    return (
        <div className="bg-[#2b2b2b] border-2 border-[#3d3d3d] rounded-xl shadow-2xl w-[360px] overflow-hidden flex flex-col hover:border-pink-500/30 transition-all">
            {/* Header */}
            <div className="bg-[#363636] px-3 py-1.5 flex justify-between items-center border-b border-[#3d3d3d]">
                <div className="flex items-center gap-2">
                    <span className="text-xs">🔬</span>
                    <span className="text-xs font-bold text-gray-200">Attention Viewer</span>
                </div>
                <span className="w-2 h-2 rounded-full bg-pink-500"></span>
            </div>

            {/* Content */}
            <div className="p-4 flex flex-col gap-4">
                {/* Attention Heatmap */}
                <div className="flex flex-col gap-2">
                    <div className="text-xs text-gray-100 font-bold tracking-wide flex justify-between items-center">
                        <span>Attention Matrix</span>
                        {attentionData && (
                            <span className="text-pink-300 text-xs font-mono">
                                {attentionData.tokens.length} tokens
                            </span>
                        )}
                    </div>
                    
                    <div className="relative bg-gradient-to-br from-[#1a1a1a] to-[#0f0f0f] border-2 border-[#3d3d3d] rounded-lg p-3 flex items-center justify-center min-h-[220px]">
                        {isLoading ? (
                            <div className="flex flex-col items-center gap-2">
                                <div className="w-8 h-8 border-2 border-pink-500 border-t-transparent rounded-full animate-spin"></div>
                                <span className="text-xs text-gray-400">Processing...</span>
                            </div>
                        ) : attentionData ? (
                            <div className="flex flex-col items-center gap-2">
                                <canvas
                                    ref={canvasRef}
                                    onMouseMove={handleCanvasHover}
                                    onMouseLeave={() => setHoverInfo(null)}
                                    className="rounded border border-pink-500/30 cursor-crosshair"
                                    style={{ imageRendering: 'pixelated' }}
                                />
                                {hoverInfo && (
                                    <div className="absolute bottom-2 left-2 bg-black/80 px-2 py-1 rounded text-xs text-white font-mono">
                                        [{hoverInfo.row}→{hoverInfo.col}]: {(hoverInfo.value * 100).toFixed(1)}%
                                    </div>
                                )}
                            </div>
                        ) : (
                            <div className="text-center text-gray-500">
                                <div className="text-2xl mb-2">🔬</div>
                                <div className="text-xs">Run Local Model to visualize Attention</div>
                            </div>
                        )}
                    </div>
                </div>

                {/* Token Importance Bar Chart */}
                {attentionData && (
                    <div className="flex flex-col gap-2">
                        <div className="text-xs text-gray-100 font-bold tracking-wide">Token Importance</div>
                        <div className="bg-gradient-to-br from-[#1a1a1a] to-[#0f0f0f] border-2 border-[#3d3d3d] rounded-lg p-3 max-h-32 overflow-y-auto scrollbar-thin">
                            <div className="flex flex-col gap-1.5">
                                {attentionData.tokens.slice(0, 10).map((token, idx) => {
                                    const importance = attentionData.token_importance[idx] || 0;
                                    const width = Math.min(100, importance * 500);
                                    return (
                                        <div key={idx} className="flex items-center gap-2">
                                            <span className="text-xs font-mono text-gray-300 w-16 truncate" title={token}>
                                                {token}
                                            </span>
                                            <div className="flex-1 h-3 bg-[#111] rounded-full overflow-hidden">
                                                <div
                                                    className="h-full bg-gradient-to-r from-pink-600 to-pink-400 rounded-full transition-all duration-500"
                                                    style={{ width: `${width}%` }}
                                                />
                                            </div>
                                            <span className="text-xs font-mono text-pink-300 w-12 text-right">
                                                {(importance * 100).toFixed(1)}%
                                            </span>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    </div>
                )}

                {/* Model Info */}
                <div className="flex items-center justify-center gap-2 bg-gradient-to-r from-[#1a1a1a] to-[#151515] rounded-lg px-4 py-2 border border-[#2a2a2a]">
                    <span className="w-2 h-2 rounded-full bg-pink-500 shadow-md shadow-pink-500/60"></span>
                    <span className="text-xs text-gray-200 font-mono">
                        {attentionData 
                            ? `${attentionData.num_layers} Layers × ${attentionData.num_heads} Heads`
                            : 'Awaiting Data'
                        }
                    </span>
                </div>
            </div>

            {/* Input Handle */}
            <Handle
                type="target"
                position={Position.Left}
                style={{
                    width: '10px',
                    height: '10px',
                    background: '#ec4899',
                    border: '1px solid #fff',
                    left: '-5px'
                }}
                title="Attention Input"
            />
        </div>
    );
}
