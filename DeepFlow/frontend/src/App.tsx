import React, { useCallback } from 'react';
import {
  ReactFlow,
  MiniMap,
  Controls,
  Background,
  useNodesState,
  useEdgesState,
  addEdge,
  type Connection,
  type Edge,
  BackgroundVariant,
  type Node,
} from '@xyflow/react';

import '@xyflow/react/dist/style.css';

import LLMNode from './nodes/LLMNode';
import ResultNode from './nodes/ResultNode';
import PromptNode from './nodes/PromptNode';
import ContextNode from './nodes/ContextNode';
import LocalLLMNode from './nodes/LocalLLMNode';
import AttentionNode from './nodes/AttentionNode';
import TokenProbNode from './nodes/TokenProbNode';
import FineTuneNode from './nodes/FineTuneNode';

const nodeTypes = {
  llmNode: LLMNode,
  resultNode: ResultNode,
  promptNode: PromptNode,
  contextNode: ContextNode,
  localLLMNode: LocalLLMNode,
  attentionNode: AttentionNode,
  tokenProbNode: TokenProbNode,
  fineTuneNode: FineTuneNode,
};

const initialNodes: Node[] = [
  // Original nodes (OpenRouter)
  { id: '1', position: { x: 50, y: 50 }, data: { label: 'System Prompt', value: 'You are a helpful AI.' }, type: 'promptNode' },
  { id: '2', position: { x: 50, y: 280 }, data: { label: 'User Input', value: 'Tell me a joke.' }, type: 'promptNode' },
  { id: '5', position: { x: 50, y: 510 }, data: { label: 'Context Buffer' }, type: 'contextNode' },
  { id: '3', position: { x: 480, y: 180 }, data: { label: 'LLM Sampler' }, type: 'llmNode' },
  { id: '4', position: { x: 920, y: 180 }, data: { label: 'Text Renderer' }, type: 'resultNode' },
  
  // New Deep Learning nodes (Local Model)
  { id: '10', position: { x: 50, y: 780 }, data: { label: 'Local LLM' }, type: 'localLLMNode' },
  { id: '11', position: { x: 520, y: 700 }, data: { label: 'Attention Visualizer' }, type: 'attentionNode' },
  { id: '12', position: { x: 520, y: 1100 }, data: { label: 'Token Probability' }, type: 'tokenProbNode' },
  { id: '13', position: { x: 920, y: 850 }, data: { label: 'Local Output' }, type: 'resultNode' },
  
  // Fine-tuning node
  { id: '20', position: { x: 920, y: 1150 }, data: { label: 'Fine-Tuning' }, type: 'fineTuneNode' },
];
const initialEdges: Edge[] = [
  // Original edges
  { id: 'e1-3', source: '1', target: '3', targetHandle: 'system-input', animated: true, style: { stroke: '#dede2e', strokeWidth: 2 } },
  { id: 'e2-3', source: '2', target: '3', targetHandle: 'user-input', animated: true, style: { stroke: '#dede2e', strokeWidth: 2 } },
  { id: 'e5-3', source: '5', target: '3', targetHandle: 'context-input', animated: true, style: { stroke: '#d84315', strokeWidth: 2 } },
  { id: 'e3-4', source: '3', target: '4', animated: true, style: { stroke: '#6b7aff', strokeWidth: 2 } },
  
  // New Deep Learning edges
  { id: 'e10-11', source: '10', sourceHandle: 'attention-output', target: '11', animated: true, style: { stroke: '#ec4899', strokeWidth: 2 } },
  { id: 'e10-12', source: '10', sourceHandle: 'prob-output', target: '12', animated: true, style: { stroke: '#06b6d4', strokeWidth: 2 } },
  { id: 'e10-13', source: '10', sourceHandle: 'text-output', target: '13', animated: true, style: { stroke: '#dede2e', strokeWidth: 2 } },
];

export default function App() {
  // FIXED: Added setNodes to the destructuring array
  const [nodes, , onNodesChange] = useNodesState<Node>(initialNodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>(initialEdges);

  const onConnect = useCallback(
    (params: Connection) => setEdges((eds) => addEdge(params, eds)),
    [setEdges],
  );

  const [status, setStatus] = React.useState<string>('Connecting...');

  React.useEffect(() => {
    fetch('http://localhost:8000/')
      .then(res => res.json())
      .then(data => setStatus(`Connected: ${data.message}`))
      .catch(err => setStatus(`Error: ${err.message}`));
  }, []);

  return (
    <div style={{ width: '100vw', height: '100vh', background: '#1a1a1a' }}>
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onConnect={onConnect}
        colorMode="dark"
      >
        <Controls style={{ fill: '#fff', backgroundColor: '#2b2b2b', borderColor: '#3d3d3d' }} />
        <MiniMap style={{ height: 120, backgroundColor: '#1a1a1a' }} zoomable pannable />
        <Background variant={BackgroundVariant.Dots} gap={20} size={1} color="#404040" />
      </ReactFlow>
      <div className="absolute top-5 right-5 z-50 bg-[#2b2b2b] border border-[#3d3d3d] rounded-lg shadow-xl p-2 flex flex-col gap-2">
        <div className="px-3 py-2 border-b border-[#3d3d3d]">
          <div className="flex items-center gap-2 text-sm font-bold text-white">
            <span className="w-2 h-2 rounded-full bg-green-500"></span>
            DeepFlow
          </div>
          <div className="text-[10px] text-gray-500 mt-0.5">{status}</div>
        </div>
        <div className="text-[10px] text-gray-400 px-3 py-1 text-center border-t border-[#3d3d3d]">
          Nodes: {nodes.length} | Edges: {edges.length}
        </div>
      </div>
    </div>
  );
}