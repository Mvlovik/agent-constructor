import { Handle, Position, type Node, type NodeProps } from '@xyflow/react'
import type { NodeData } from './types'

type FlowNodeProps = NodeProps<Node<NodeData>>

function InputNode() {
  return (
    <div className="flow-node flow-node--input">
      <div className="flow-node__title">Вход</div>
      <div className="flow-node__sub">запрос и вложения</div>
      <Handle type="source" position={Position.Right} id="out" />
    </div>
  )
}

function OutputNode() {
  return (
    <div className="flow-node flow-node--output">
      <Handle type="target" position={Position.Left} id="in" />
      <div className="flow-node__title">Выход</div>
      <div className="flow-node__sub">итоговый результат</div>
    </div>
  )
}

function AgentNode({ data }: FlowNodeProps) {
  return (
    <div className="flow-node flow-node--agent">
      <Handle type="target" position={Position.Left} id="in" />
      <div className="flow-node__title">{data.agentName || data.label || 'Агент'}</div>
      <div className="flow-node__sub">
        {data.provider} · {data.model}
      </div>
      <Handle type="source" position={Position.Right} id="out" />
    </div>
  )
}

function ConditionNode({ data }: FlowNodeProps) {
  const modeLabel =
    data.mode === 'not_contains' ? 'не содержит' : data.mode === 'regex' ? 'regex' : 'содержит'
  return (
    <div className="flow-node flow-node--condition">
      <Handle type="target" position={Position.Left} id="in" />
      <div className="flow-node__title">Условие</div>
      <div className="flow-node__sub">
        {modeLabel}: {String(data.pattern ?? '') || '…'}
      </div>
      <Handle type="source" position={Position.Right} id="true" style={{ top: '35%' }} />
      <Handle type="source" position={Position.Right} id="false" style={{ top: '70%' }} />
      <div className="handle-label handle-label--true">да</div>
      <div className="handle-label handle-label--false">нет</div>
    </div>
  )
}

function MergeNode() {
  return (
    <div className="flow-node flow-node--merge">
      <Handle type="target" position={Position.Left} id="in" />
      <div className="flow-node__title">Слияние</div>
      <div className="flow-node__sub">объединяет ветки</div>
      <Handle type="source" position={Position.Right} id="out" />
    </div>
  )
}

export const nodeTypes = {
  input: InputNode,
  output: OutputNode,
  agent: AgentNode,
  condition: ConditionNode,
  merge: MergeNode,
}
