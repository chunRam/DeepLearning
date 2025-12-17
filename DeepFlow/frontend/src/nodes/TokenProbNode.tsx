import { Handle, Position, type NodeProps } from '@xyflow/react';
import { useState, useEffect } from 'react';

interface TokenProbability {
    step: number;
    token: string;
    token_id: number;
    probability: number;
    top_alternatives: Array<{
        token: string;
        probability: number;
    }>;
}

export default function TokenProbNode({ id: _id, data: _data }: NodeProps) {
    const [tokenProbs, setTokenProbs] = useState<TokenProbability[]>([]);
    const [selectedStep, setSelectedStep] = useState<number | null>(null);


    // Listen for token probability data
    useEffect(() => {
        const handleProbUpdate = (event: Event) => {
            const customEvent = event as CustomEvent;
            if (customEvent.detail?.token_probabilities) {
                setTokenProbs(customEvent.detail.token_probabilities);
                setSelectedStep(0);
            }
        };

        window.addEventListener('token-prob-update', handleProbUpdate);
        return () => window.removeEventListener('token-prob-update', handleProbUpdate);
    }, []);

    const selectedProb = selectedStep !== null ? tokenProbs[selectedStep] : null;

    // 확률을 퍼센트로 변환
    const formatProb = (p: number) => (p * 100).toFixed(1);

    // 확률에 따른 색상
    const getProbColor = (p: number) => {
        if (p > 0.5) return 'from-green-600 to-green-400';
        if (p > 0.2) return 'from-yellow-600 to-yellow-400';
        if (p > 0.1) return 'from-orange-600 to-orange-400';
        return 'from-red-600 to-red-400';
    };

    return (
        <div className="bg-[#2b2b2b] border-2 border-[#3d3d3d] rounded-xl shadow-2xl w-[380px] overflow-hidden flex flex-col hover:border-cyan-500/30 transition-all">
            {/* Header */}
            <div className="bg-[#363636] px-3 py-1.5 flex justify-between items-center border-b border-[#3d3d3d]">
                <div className="flex items-center gap-2">
                    <span className="text-xs">📊</span>
                    <span className="text-xs font-bold text-gray-200">Token Probability</span>
                </div>
                <span className="w-2 h-2 rounded-full bg-cyan-500"></span>
            </div>

            {/* Content */}
            <div className="p-4 flex flex-col gap-4">
                {/* Token Timeline */}
                <div className="flex flex-col gap-2">
                    <div className="text-xs text-gray-100 font-bold tracking-wide flex justify-between items-center">
                        <span>Generation Timeline</span>
                        {tokenProbs.length > 0 && (
                            <span className="text-cyan-300 text-xs font-mono">
                                {tokenProbs.length} tokens
                            </span>
                        )}
                    </div>

                    <div className="bg-gradient-to-br from-[#1a1a1a] to-[#0f0f0f] border-2 border-[#3d3d3d] rounded-lg p-3">
                        {tokenProbs.length > 0 ? (
                            <div className="flex flex-wrap gap-1.5 max-h-20 overflow-y-auto scrollbar-thin">
                                {tokenProbs.map((tp, idx) => (
                                    <button
                                        key={idx}
                                        onClick={() => setSelectedStep(idx)}
                                        className={`
                                            px-2 py-1 rounded text-xs font-mono transition-all
                                            ${selectedStep === idx
                                                ? 'bg-cyan-500 text-white shadow-lg shadow-cyan-500/50'
                                                : 'bg-[#333] text-gray-300 hover:bg-[#444]'
                                            }
                                        `}
                                        title={`Step ${idx}: ${tp.token} (${formatProb(tp.probability)}%)`}
                                    >
                                        {tp.token.trim() || '⎵'}
                                    </button>
                                ))}
                            </div>
                        ) : (
                            <div className="text-center text-gray-500 py-4">
                                <div className="text-2xl mb-2">📊</div>
                                <div className="text-xs">Run Local Model to see probabilities</div>
                            </div>
                        )}
                    </div>
                </div>

                {/* Selected Token Details */}
                {selectedProb && (
                    <div className="flex flex-col gap-2">
                        <div className="text-xs text-gray-100 font-bold tracking-wide">
                            Step {selectedProb.step}: Selected Token
                        </div>
                        
                        {/* Selected Token Highlight */}
                        <div className="bg-gradient-to-r from-cyan-900/30 to-cyan-800/30 border-2 border-cyan-500/50 rounded-lg p-3 flex items-center justify-between">
                            <div className="flex items-center gap-3">
                                <span className="text-lg font-mono text-white bg-cyan-600 px-3 py-1 rounded">
                                    {selectedProb.token.trim() || '⎵'}
                                </span>
                                <span className="text-xs text-gray-400">ID: {selectedProb.token_id}</span>
                            </div>
                            <div className="text-right">
                                <div className="text-lg font-bold text-cyan-300">
                                    {formatProb(selectedProb.probability)}%
                                </div>
                                <div className="text-xs text-gray-400">probability</div>
                            </div>
                        </div>

                        {/* Alternative Tokens */}
                        <div className="text-xs text-gray-100 font-bold tracking-wide mt-1">
                            Top Alternatives
                        </div>
                        <div className="bg-gradient-to-br from-[#1a1a1a] to-[#0f0f0f] border-2 border-[#3d3d3d] rounded-lg p-3">
                            <div className="flex flex-col gap-2">
                                {selectedProb.top_alternatives.slice(0, 5).map((alt, idx) => {
                                    const isSelected = alt.token === selectedProb.token;
                                    return (
                                        <div key={idx} className="flex items-center gap-2">
                                            <span className="w-5 text-xs text-gray-500 font-mono">
                                                #{idx + 1}
                                            </span>
                                            <span className={`text-xs font-mono w-20 truncate ${isSelected ? 'text-cyan-300 font-bold' : 'text-gray-300'}`}>
                                                {alt.token.trim() || '⎵'}
                                            </span>
                                            <div className="flex-1 h-4 bg-[#111] rounded-full overflow-hidden">
                                                <div
                                                    className={`h-full bg-gradient-to-r ${getProbColor(alt.probability)} rounded-full transition-all duration-500 flex items-center justify-end pr-1`}
                                                    style={{ width: `${Math.max(5, alt.probability * 100)}%` }}
                                                >
                                                    {alt.probability > 0.1 && (
                                                        <span className="text-[9px] text-white font-bold">
                                                            {formatProb(alt.probability)}%
                                                        </span>
                                                    )}
                                                </div>
                                            </div>
                                            {alt.probability <= 0.1 && (
                                                <span className="text-xs font-mono text-gray-400 w-12 text-right">
                                                    {formatProb(alt.probability)}%
                                                </span>
                                            )}
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    </div>
                )}

                {/* Probability Distribution Chart */}
                {tokenProbs.length > 0 && (
                    <div className="flex flex-col gap-2">
                        <div className="text-xs text-gray-100 font-bold tracking-wide">
                            Confidence Over Time
                        </div>
                        <div className="bg-gradient-to-br from-[#1a1a1a] to-[#0f0f0f] border-2 border-[#3d3d3d] rounded-lg p-3 h-16">
                            <div className="flex items-end h-full gap-0.5">
                                {tokenProbs.map((tp, idx) => {
                                    const height = Math.max(5, tp.probability * 100);
                                    return (
                                        <div
                                            key={idx}
                                            className={`flex-1 rounded-t transition-all cursor-pointer ${
                                                selectedStep === idx
                                                    ? 'bg-cyan-400'
                                                    : 'bg-cyan-600 hover:bg-cyan-500'
                                            }`}
                                            style={{ height: `${height}%` }}
                                            onClick={() => setSelectedStep(idx)}
                                            title={`${tp.token}: ${formatProb(tp.probability)}%`}
                                        />
                                    );
                                })}
                            </div>
                        </div>
                    </div>
                )}

                {/* Status Bar */}
                <div className="flex items-center justify-center gap-2 bg-gradient-to-r from-[#1a1a1a] to-[#151515] rounded-lg px-4 py-2 border border-[#2a2a2a]">
                    <span className="w-2 h-2 rounded-full bg-cyan-500 shadow-md shadow-cyan-500/60"></span>
                    <span className="text-xs text-gray-200 font-mono">
                        {tokenProbs.length > 0
                            ? `Avg Confidence: ${formatProb(tokenProbs.reduce((a, b) => a + b.probability, 0) / tokenProbs.length)}%`
                            : 'Awaiting Generation'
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
                    background: '#06b6d4',
                    border: '1px solid #fff',
                    left: '-5px'
                }}
                title="Probability Input"
            />
        </div>
    );
}
