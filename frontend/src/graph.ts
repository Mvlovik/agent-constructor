import type { FlowEdge, FlowNode, FlowNodeType, Graph, NodeData } from './types'

export const INPUT_ID = 'input-1'
export const OUTPUT_ID = 'output-1'

export function initialGraph(): Graph {
  return {
    nodes: [
      { id: INPUT_ID, type: 'input', position: { x: 80, y: 170 }, data: { label: 'Вход' } },
      { id: OUTPUT_ID, type: 'output', position: { x: 760, y: 170 }, data: { label: 'Выход' } },
    ],
    edges: [],
  }
}

export function serializeGraph(nodes: FlowNode[], edges: FlowEdge[]): Graph {
  return {
    nodes: nodes.map((node) => ({
      id: node.id,
      type: node.type,
      position: node.position,
      data: node.data,
    })),
    edges: edges.map((edge) => ({
      id: edge.id,
      source: edge.source,
      target: edge.target,
      sourceHandle: edge.sourceHandle ?? null,
      targetHandle: edge.targetHandle ?? null,
    })),
  }
}

export function createNode(type: FlowNodeType, data: NodeData, nodes: FlowNode[]): FlowNode {
  return {
    id: `${type}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    type,
    position: {
      x: 260 + ((nodes.length * 47) % 260),
      y: 70 + ((nodes.length * 61) % 260),
    },
    data,
  }
}

export function isFixedNode(node: FlowNode | null): boolean {
  return node?.type === 'input' || node?.type === 'output'
}
