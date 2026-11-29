import '@xyflow/react/dist/style.css';
import React from 'react';
import {
  BaseEdge,
  EdgeLabelRenderer,
  MiniMap,
  ReactFlow,
  ReactFlowProvider,
  getBezierPath,
  useReactFlow,
  type Connection,
  type Edge,
  type EdgeProps,
} from '@xyflow/react';
import { GitFork, ImagePlus, Type, Workflow, X } from 'lucide-react';
import { toast } from 'sonner';
import { usePresetStore } from '@/store/preset-store';
import { useGraphStore, COMPOSER_NODE_ID, OUTPUT_NODE_ID } from '@/store/graph-store';
import { ImageInputNode } from './ImageInputNode';
import { TextInputNode } from './TextInputNode';
import { ComposerNode } from './ComposerNode';
import { OutputNode } from './OutputNode';
import { Button } from '@/components/ui/button';

const nodeTypes = {
  imageInput: ImageInputNode,
  textInput: TextInputNode,
  composer: ComposerNode,
  outputNode: OutputNode,
};

const DeletableEdge: React.FC<EdgeProps> = ({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  style,
  markerEnd,
  selected,
}) => {
  const [hovered, setHovered] = React.useState(false);
  const [edgePath, labelX, labelY] = getBezierPath({
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
  });

  const removeSelf = (e: React.MouseEvent) => {
    e.stopPropagation();
    useGraphStore.getState().onEdgesChange([{ id, type: 'remove' }]);
  };

  return (
    <g
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onDoubleClick={removeSelf}
    >
      <BaseEdge
        path={edgePath}
        markerEnd={markerEnd}
        interactionWidth={24}
        style={{
          ...style,
          strokeWidth: selected || hovered ? 3 : style?.strokeWidth ?? 2,
        }}
      />
      {(hovered || selected) && (
        <EdgeLabelRenderer>
          <div
            style={{
              position: 'absolute',
              transform: `translate(-50%, -50%) translate(${labelX}px,${labelY}px)`,
              pointerEvents: 'all',
            }}
            className="nodrag nopan"
            onMouseEnter={() => setHovered(true)}
            onMouseLeave={() => setHovered(false)}
          >
            <button
              type="button"
              aria-label="Disconnect edge"
              title="Disconnect (or double-click edge)"
              onClick={removeSelf}
              className="w-5 h-5 rounded-full bg-white border border-[#E3E2DF] text-[#5E5F5C] hover:text-[#BA1A1A] hover:border-[#BA1A1A] shadow-sm flex items-center justify-center transition-colors"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        </EdgeLabelRenderer>
      )}
    </g>
  );
};

const edgeTypes = {
  default: DeletableEdge,
};

function formatRatio(w: number, h: number): string {
  const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));
  const d = gcd(w, h);
  return `${w / d}:${h / d}`;
}

const WorkflowCanvasInner: React.FC = () => {
  const preset = usePresetStore((s) => s.preset);
  const nodes = useGraphStore((s) => s.nodes);
  const edges = useGraphStore((s) => s.edges);
  const onNodesChange = useGraphStore((s) => s.onNodesChange);
  const onEdgesChange = useGraphStore((s) => s.onEdgesChange);
  const isValidConnection = useGraphStore((s) => s.isValidConnection);
  const connectWithSlotRules = useGraphStore((s) => s.connectWithSlotRules);
  const addInputNode = useGraphStore((s) => s.addInputNode);

  const { fitView, zoomTo } = useReactFlow();
  const [zoomActive, setZoomActive] = React.useState<'fit' | '100'>('fit');

  const handleConnect = React.useCallback(
    (connection: Connection) => {
      if (!isValidConnection(connection, preset.slots)) {
        toast.error('Incompatible port type: connect IMAGE→image or TEXT→text.');
        return;
      }
      connectWithSlotRules(connection, preset.slots);
    },
    [connectWithSlotRules, isValidConnection, preset.slots]
  );

  const checkValid = React.useCallback(
    (connection: Connection | Edge) => isValidConnection(connection, preset.slots),
    [isValidConnection, preset.slots]
  );

  const handleTidyGraph = () => {
    const inputNodes = nodes.filter(
      (n) => n.type === 'imageInput' || n.type === 'textInput'
    );
    let yCursor = 20;
    const changes = nodes.map((n) => {
      if (n.id === COMPOSER_NODE_ID) {
        return {
          id: n.id,
          type: 'position' as const,
          position: { x: 400, y: 150 },
        };
      }
      if (n.id === OUTPUT_NODE_ID) {
        return {
          id: n.id,
          type: 'position' as const,
          position: { x: 820, y: 130 },
        };
      }
      const idx = inputNodes.findIndex((inp) => inp.id === n.id);
      const pos = { x: 40, y: yCursor };
      yCursor += inputNodes[idx]?.type === 'imageInput' ? 190 : 94;
      return {
        id: n.id,
        type: 'position' as const,
        position: pos,
      };
    });
    onNodesChange(changes);
    requestAnimationFrame(() => {
      void fitView({ padding: 0.14, duration: 150 });
      setZoomActive('fit');
    });
  };

  return (
    <div className="relative w-full h-full studio-dot-grid">
      {/* Top Floating Node Palette Bar */}
      <div className="absolute top-4 left-4 right-4 z-10 flex items-center justify-between pointer-events-none">
        <div className="pointer-events-auto inline-flex items-center gap-1.5 p-1 rounded-[8px] bg-white border border-[#E3E2DF] studio-shadow">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-7 px-2.5 text-xs border-[#E3E2DF]"
            onClick={() => addInputNode('image')}
          >
            <ImagePlus className="w-3.5 h-3.5 mr-1.5 text-[#2563EB]" />
            Image Node
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-7 px-2.5 text-xs border-[#E3E2DF]"
            onClick={() => addInputNode('text')}
          >
            <Type className="w-3.5 h-3.5 mr-1.5 text-[#904D00]" />
            Text Slot
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-7 px-2.5 text-xs border-[#E3E2DF]"
            onClick={() => {
              void fitView({ padding: 0.14, duration: 150 });
            }}
          >
            <Workflow className="w-3.5 h-3.5 mr-1.5 text-[#5E5F5C]" />
            Composer
          </Button>
        </div>

        <div className="pointer-events-auto inline-flex items-center h-7 px-3 rounded-full bg-white border border-[#E3E2DF] studio-shadow">
          <span className="font-mono text-[11px] text-[#5E5F5C] tabular-nums">
            {nodes.length} nodes · {edges.length} typed edges
          </span>
        </div>
      </div>

      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onEdgeDoubleClick={(_, edge) =>
          onEdgesChange([{ id: edge.id, type: 'remove' }])
        }
        onConnect={handleConnect}
        isValidConnection={checkValid}
        fitView
        fitViewOptions={{ padding: 0.14 }}
        minZoom={0.4}
        maxZoom={1.5}
        proOptions={{ hideAttribution: true }}
      >
        <MiniMap
          pannable
          zoomable
          nodeColor={(n) => {
            if (n.type === 'imageInput') return '#2563EB';
            if (n.type === 'textInput') return '#D97706';
            if (n.type === 'composer') return '#1C1917';
            return '#7E7570';
          }}
          className="!bg-white !border !border-[#E3E2DF] !rounded-[8px] !w-36 !h-20"
        />
      </ReactFlow>

      {/* Bottom Floating Canvas Controls */}
      <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-10 pointer-events-auto">
        <div className="inline-flex items-center gap-2 h-9 px-3 rounded-full bg-white border border-[#E3E2DF] studio-shadow">
          <span className="font-mono text-[11px] text-[#1B1C1A] tabular-nums">
            {preset.canvas.width} × {preset.canvas.height} ·{' '}
            {formatRatio(preset.canvas.width, preset.canvas.height)}
          </span>
          <span className="w-px h-3.5 bg-[#E3E2DF]" aria-hidden="true" />
          <button
            type="button"
            onClick={handleTidyGraph}
            className="inline-flex items-center gap-1 text-[11px] font-medium text-[#5E5F5C] hover:text-[#1B1C1A] transition-colors duration-150"
          >
            <GitFork className="w-3.5 h-3.5" />
            <span>Tidy Graph</span>
          </button>
          <span className="w-px h-3.5 bg-[#E3E2DF]" aria-hidden="true" />
          <div className="flex items-center gap-1" role="group" aria-label="Canvas zoom">
            <button
              type="button"
              onClick={() => {
                setZoomActive('fit');
                void fitView({ padding: 0.14, duration: 150 });
              }}
              className={`px-1.5 py-0.5 rounded-[4px] font-mono text-[11px] transition-colors ${
                zoomActive === 'fit'
                  ? 'bg-[#EFEEEA] text-[#1B1C1A]'
                  : 'text-[#5E5F5C] hover:text-[#1B1C1A]'
              }`}
            >
              Fit
            </button>
            <button
              type="button"
              onClick={() => {
                setZoomActive('100');
                void zoomTo(1, { duration: 150 });
              }}
              className={`px-1.5 py-0.5 rounded-[4px] font-mono text-[11px] transition-colors ${
                zoomActive === '100'
                  ? 'bg-[#EFEEEA] text-[#1B1C1A]'
                  : 'text-[#5E5F5C] hover:text-[#1B1C1A]'
              }`}
            >
              100%
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export const WorkflowCanvas: React.FC = () => (
  <ReactFlowProvider>
    <WorkflowCanvasInner />
  </ReactFlowProvider>
);
