import {
  addEdge,
  applyEdgeChanges,
  applyNodeChanges,
  type Connection,
  type Edge,
  type EdgeChange,
  type Node,
  type NodeChange,
} from '@xyflow/react';
import { create } from 'zustand';
import type { ResolvedInputs, SlotDefinition } from '../engine/schema';

export type ImageInputNodeData = {
  kind: 'image';
  label: string;
  assetKey: string;
};

export type TextInputNodeData = {
  kind: 'text';
  label: string;
  value: string;
};

export type ComposerNodeData = {
  kind: 'composer';
  label: string;
};

export type OutputNodeData = {
  kind: 'output';
  label: string;
};

export type WorkflowNodeData =
  | ImageInputNodeData
  | TextInputNodeData
  | ComposerNodeData
  | OutputNodeData;

export type WorkflowNode = Node<WorkflowNodeData>;

export const COMPOSER_NODE_ID = 'composer-main';
export const OUTPUT_NODE_ID = 'output-main';

const INITIAL_NODES: WorkflowNode[] = [
  {
    id: 'in-backdrop',
    type: 'imageInput',
    position: { x: 40, y: 20 },
    data: { kind: 'image', label: 'Backdrop', assetKey: '' },
  },
  {
    id: 'in-product',
    type: 'imageInput',
    position: { x: 40, y: 210 },
    data: { kind: 'image', label: 'Product', assetKey: '' },
  },
  {
    id: 'in-title',
    type: 'textInput',
    position: { x: 40, y: 400 },
    data: { kind: 'text', label: 'Title', value: '' },
  },
  {
    id: 'in-tagline',
    type: 'textInput',
    position: { x: 40, y: 492 },
    data: { kind: 'text', label: 'Tagline', value: '' },
  },
  {
    id: COMPOSER_NODE_ID,
    type: 'composer',
    position: { x: 400, y: 150 },
    data: { kind: 'composer', label: 'Composer' },
  },
  {
    id: OUTPUT_NODE_ID,
    type: 'outputNode',
    position: { x: 820, y: 130 },
    data: { kind: 'output', label: 'Output' },
  },
];

const INITIAL_EDGES: Edge[] = [
  {
    id: 'e-backdrop',
    source: 'in-backdrop',
    sourceHandle: 'out',
    target: COMPOSER_NODE_ID,
    targetHandle: 'slot:backdrop',
    style: { stroke: '#2563EB', strokeWidth: 2 },
  },
  {
    id: 'e-product',
    source: 'in-product',
    sourceHandle: 'out',
    target: COMPOSER_NODE_ID,
    targetHandle: 'slot:product',
    style: { stroke: '#2563EB', strokeWidth: 2 },
  },
  {
    id: 'e-title',
    source: 'in-title',
    sourceHandle: 'out',
    target: COMPOSER_NODE_ID,
    targetHandle: 'slot:title',
    style: { stroke: '#D97706', strokeWidth: 2 },
  },
  {
    id: 'e-tagline',
    source: 'in-tagline',
    sourceHandle: 'out',
    target: COMPOSER_NODE_ID,
    targetHandle: 'slot:tagline',
    style: { stroke: '#D97706', strokeWidth: 2 },
  },
  {
    id: 'e-output',
    source: COMPOSER_NODE_ID,
    sourceHandle: 'out',
    target: OUTPUT_NODE_ID,
    targetHandle: 'in',
    style: { stroke: '#1C1917', strokeWidth: 2 },
  },
];

export interface GraphStoreState {
  nodes: WorkflowNode[];
  edges: Edge[];
  onNodesChange: (changes: NodeChange<WorkflowNode>[]) => void;
  onEdgesChange: (changes: EdgeChange[]) => void;
  isValidConnection: (
    connection: Connection | Edge,
    slots: SlotDefinition[]
  ) => boolean;
  connectWithSlotRules: (
    connection: Connection,
    slots: SlotDefinition[]
  ) => void;
  updateInputNodeData: (
    nodeId: string,
    patch: Partial<ImageInputNodeData> | Partial<TextInputNodeData>
  ) => void;
  addInputNode: (
    kind: 'image' | 'text',
    label?: string,
    connectToSlotId?: string
  ) => string;
  removeInputNode: (nodeId: string) => void;
  reconcileEdgesWithSlots: (slots: SlotDefinition[]) => void;
  applySlotValues: (values: Record<string, string>) => void;
}

export const useGraphStore = create<GraphStoreState>((set, get) => ({
  nodes: INITIAL_NODES,
  edges: INITIAL_EDGES,

  onNodesChange: (changes) =>
    set((state) => {
      // Protect core Composer and Output nodes from accidental Delete/Backspace removal
      const safeChanges = changes.filter(
        (c) =>
          !(
            c.type === 'remove' &&
            (c.id === COMPOSER_NODE_ID || c.id === OUTPUT_NODE_ID)
          )
      );
      return {
        nodes: applyNodeChanges(safeChanges, state.nodes),
      };
    }),

  onEdgesChange: (changes) =>
    set((state) => ({
      edges: applyEdgeChanges(changes, state.edges),
    })),

  isValidConnection: (connection, slots) => {
    const sourceNode = get().nodes.find((n) => n.id === connection.source);
    const targetNode = get().nodes.find((n) => n.id === connection.target);
    if (!sourceNode || !targetNode) return false;
    if (sourceNode.id === targetNode.id) return false;

    if (
      sourceNode.data.kind === 'composer' &&
      targetNode.data.kind === 'output'
    ) {
      return true;
    }

    if (
      (sourceNode.data.kind === 'image' || sourceNode.data.kind === 'text') &&
      targetNode.data.kind === 'composer'
    ) {
      const handle = connection.targetHandle ?? '';
      if (!handle.startsWith('slot:')) return false;
      const slotId = handle.slice('slot:'.length);
      const slot = slots.find((s) => s.id === slotId);
      if (!slot) return false;
      return slot.kind === sourceNode.data.kind;
    }

    return false;
  },

  connectWithSlotRules: (connection, slots) => {
    if (!get().isValidConnection(connection, slots)) return;
    const sourceNode = get().nodes.find((n) => n.id === connection.source);
    if (!sourceNode) return;

    const stroke =
      sourceNode.data.kind === 'image'
        ? '#2563EB'
        : sourceNode.data.kind === 'text'
        ? '#D97706'
        : '#1C1917';

    set((state) => {
      const filtered = state.edges.filter(
        (e) =>
          !(
            e.target === connection.target &&
            (e.targetHandle ?? null) === (connection.targetHandle ?? null)
          )
      );
      const nextEdge: Edge = {
        ...connection,
        id: `e-${connection.source}-${connection.targetHandle ?? 'in'}-${crypto.randomUUID().slice(0, 6)}`,
        style: { stroke, strokeWidth: 2 },
      };
      return {
        edges: addEdge(nextEdge, filtered),
      };
    });
  },

  updateInputNodeData: (nodeId, patch) => {
    set((state) => ({
      nodes: state.nodes.map((node) => {
        if (node.id !== nodeId) return node;
        return {
          ...node,
          data: { ...node.data, ...patch } as WorkflowNodeData,
        };
      }),
    }));
  },

  addInputNode: (kind, label, connectToSlotId) => {
    const existingInputs = get().nodes.filter(
      (n) => n.data.kind === 'image' || n.data.kind === 'text'
    );
    const id = `in-${kind}-${crypto.randomUUID().slice(0, 8)}`;
    const y = 12 + existingInputs.length * 98;
    const defaultLabel =
      label ??
      (kind === 'image'
        ? `Image ${existingInputs.length + 1}`
        : `Text ${existingInputs.length + 1}`);

    const newNode: WorkflowNode =
      kind === 'image'
        ? {
            id,
            type: 'imageInput',
            position: { x: 24, y },
            data: { kind: 'image', label: defaultLabel, assetKey: '' },
          }
        : {
            id,
            type: 'textInput',
            position: { x: 24, y },
            data: { kind: 'text', label: defaultLabel, value: 'New copy' },
          };

    set((state) => {
      const nextEdges = connectToSlotId
        ? [
            ...state.edges.filter(
              (e) =>
                !(
                  e.target === COMPOSER_NODE_ID &&
                  e.targetHandle === `slot:${connectToSlotId}`
                )
            ),
            {
              id: `e-${id}-${connectToSlotId}`,
              source: id,
              sourceHandle: 'out',
              target: COMPOSER_NODE_ID,
              targetHandle: `slot:${connectToSlotId}`,
              style: {
                stroke: kind === 'image' ? '#2563EB' : '#D97706',
                strokeWidth: 2,
              },
            },
          ]
        : state.edges;
      return {
        nodes: [...state.nodes, newNode],
        edges: nextEdges,
      };
    });

    return id;
  },

  removeInputNode: (nodeId) => {
    if (nodeId === COMPOSER_NODE_ID || nodeId === OUTPUT_NODE_ID) return;
    set((state) => ({
      nodes: state.nodes.filter((n) => n.id !== nodeId),
      edges: state.edges.filter((e) => e.source !== nodeId && e.target !== nodeId),
    }));
  },

  reconcileEdgesWithSlots: (slots) => {
    const slotMap = new Map(slots.map((s) => [s.id, s]));
    set((state) => {
      const nodeMap = new Map(state.nodes.map((n) => [n.id, n]));
      const validEdges = state.edges.filter((e) => {
        if (e.target !== COMPOSER_NODE_ID) return true;
        if (!e.targetHandle?.startsWith('slot:')) return false;
        const slotId = e.targetHandle.slice('slot:'.length);
        const slot = slotMap.get(slotId);
        const src = nodeMap.get(e.source);
        return Boolean(slot && src && src.data.kind === slot.kind);
      });
      if (validEdges.length === state.edges.length) return state;
      return { edges: validEdges };
    });
  },

  applySlotValues: (values) => {
    const { nodes, edges } = get();
    set({
      nodes: nodes.map((node) => {
        const edge = edges.find(
          (e) =>
            e.source === node.id &&
            e.target === COMPOSER_NODE_ID &&
            e.targetHandle?.startsWith('slot:')
        );
        if (!edge || !edge.targetHandle) return node;
        const slotId = edge.targetHandle.slice('slot:'.length);
        const val = values[slotId];
        if (val === undefined) return node;

        if (node.data.kind === 'image') {
          return {
            ...node,
            data: { ...node.data, assetKey: val },
          };
        }
        if (node.data.kind === 'text') {
          return {
            ...node,
            data: { ...node.data, value: val },
          };
        }
        return node;
      }),
    });
  },
}));

export function resolveGraphInputs(
  slots: SlotDefinition[],
  nodes: WorkflowNode[],
  edges: Edge[]
): ResolvedInputs {
  const result: ResolvedInputs = {};
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));

  for (const slot of slots) {
    const incoming = edges.find(
      (e) => e.target === COMPOSER_NODE_ID && e.targetHandle === `slot:${slot.id}`
    );
    if (!incoming) continue;
    const sourceNode = nodeMap.get(incoming.source);
    if (!sourceNode) continue;

    if (slot.kind === 'image' && sourceNode.data.kind === 'image') {
      result[slot.id] = {
        kind: 'image',
        assetKey: sourceNode.data.assetKey,
        label: sourceNode.data.label,
      };
    } else if (slot.kind === 'text' && sourceNode.data.kind === 'text') {
      result[slot.id] = {
        kind: 'text',
        value: sourceNode.data.value,
      };
    }
  }

  return result;
}
