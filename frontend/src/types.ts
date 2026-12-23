import type { Edge, Node } from '@xyflow/react'

export type Provider = 'deepseek' | 'gemini'
export type ConditionMode = 'contains' | 'not_contains' | 'regex'
export type FlowNodeType = 'input' | 'agent' | 'condition' | 'merge' | 'output'

export interface Agent {
  id: number
  name: string
  description: string
  provider: Provider
  base_url: string
  model: string
  reasoning: boolean
  system_prompt: string
  temperature: number
  has_token: boolean
}

export interface AgentForm {
  name: string
  description: string
  provider: Provider
  base_url: string
  api_token: string
  model: string
  reasoning: boolean
  system_prompt: string
  temperature: number
}

export interface NodeData {
  label?: string
  agentId?: number
  agentName?: string
  provider?: Provider
  model?: string
  mode?: ConditionMode
  pattern?: string
  [key: string]: unknown
}

export type FlowNode = Node<NodeData, FlowNodeType>
export type FlowEdge = Edge

export interface Graph {
  nodes: FlowNode[]
  edges: FlowEdge[]
}

export interface WorkflowSummary {
  id: number
  name: string
}

export interface Workflow {
  id: number
  name: string
  graph: Graph
}

export interface Uploaded {
  id: string
  filename: string
  mime: string
  kind: 'text' | 'pdf' | 'image'
}

export interface NodeResult {
  id: string
  label: string
  type: string
  status: 'done' | 'skipped' | 'error'
  output: string
  reasoning: string
  error: string
  cond: boolean | null
}

export interface RunResult {
  final: { nodeId: string; label: string; text: string }[]
  nodes: NodeResult[]
}
