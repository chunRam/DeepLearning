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

const nodeTypes = {
  llmNode: LLMNode,
  resultNode: ResultNode,
  promptNode: PromptNode,
  contextNode: ContextNode,
};

const initialNodes: Node[] = [
  { id: '1', position: { x: 50, y: 50 }, data: { label: 'System Prompt', value: 'You are a helpful AI.' }, type: 'promptNode' },
  { id: '2', position: { x: 50, y: 300 }, data: { label: 'User Input', value: 'Tell me a joke.' }, type: 'promptNode' },
  { id: '5', position: { x: 50, y: 550 }, data: { label: 'Context Buffer' }, type: 'contextNode' },
  { id: '3', position: { x: 450, y: 200 }, data: { label: 'LLM Sampler' }, type: 'llmNode' },
  { id: '4', position: { x: 900, y: 200 }, data: { label: 'Text Renderer' }, type: 'resultNode' },
];
const initialEdges: Edge[] = [
  { id: 'e1-3', source: '1', target: '3', targetHandle: 'system-input', animated: true },
  { id: 'e2-3', source: '2', target: '3', targetHandle: 'user-input', animated: true },
  { id: 'e5-3', source: '5', target: '3', targetHandle: 'context-input', animated: true, style: { stroke: '#d84315', strokeWidth: 2 } },
  { id: 'e3-4', source: '3', target: '4', animated: true, style: { stroke: '#2979ff', strokeWidth: 2 } },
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
    <div style={{ width: '100vw', height: '100vh', background: '#121212' }}>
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
        <Background variant={BackgroundVariant.Dots} gap={40} size={2} color="#454545" />
      </ReactFlow>
      <div className="absolute top-5 right-5 z-50 bg-[#2b2b2b] px-6 py-4 rounded-lg border border-[#3d3d3d] shadow-2xl text-white">
        <h1 className="text-xl font-bold flex items-center gap-2">
          <span className="w-3 h-3 rounded-full bg-green-500 animate-pulse"></span>
          DeepFlow Engine
        </h1>
        <p className="text-sm text-gray-400 mt-1">Status: {status}</p>
      </div>
    </div>
  );
}