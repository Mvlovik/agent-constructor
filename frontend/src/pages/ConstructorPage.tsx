import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  addEdge,
  Background,
  Controls,
  MarkerType,
  MiniMap,
  ReactFlow,
  useEdgesState,
  useNodesState,
  type Connection,
  type OnEdgesChange,
  type OnNodesChange,
} from '@xyflow/react'
import { api } from '../api'
import { Inspector } from '../components/Inspector'
import { Palette } from '../components/Palette'
import { ResultsPanel } from '../components/ResultsPanel'
import { RunPanel } from '../components/RunPanel'
import { Toasts } from '../components/Toasts'
import { createNode, initialGraph, isFixedNode, serializeGraph } from '../graph'
import { nodeTypes } from '../nodes'
import type {
  Agent,
  FlowEdge,
  FlowNode,
  NodeData,
  RunResult,
  Uploaded,
  WorkflowSummary,
} from '../types'
import { errorMessage } from '../utils'

type ConstructorPageProps = {
  agents: Agent[]
  onGoToAgents: () => void
}

export function ConstructorPage({ agents, onGoToAgents }: ConstructorPageProps) {
  const initial = useMemo(initialGraph, [])
  const [nodes, setNodes, onNodesChange] = useNodesState<FlowNode>(initial.nodes)
  const [edges, setEdges, onEdgesChange] = useEdgesState<FlowEdge>(initial.edges)
  const [selectedId, setSelectedId] = useState<string | null>(null)

  const [workflows, setWorkflows] = useState<WorkflowSummary[]>([])
  const [workflowId, setWorkflowId] = useState<number | null>(null)
  const [loadId, setLoadId] = useState('')
  const [workflowName, setWorkflowName] = useState('Новая цепочка')
  const [saveMessage, setSaveMessage] = useState('')
  const [saveError, setSaveError] = useState('')

  const [prompt, setPrompt] = useState('')
  const [uploaded, setUploaded] = useState<Uploaded[]>([])
  const [uploading, setUploading] = useState(false)
  const [running, setRunning] = useState(false)
  const [elapsed, setElapsed] = useState(0)
  const [runError, setRunError] = useState('')
  const [runNotice, setRunNotice] = useState('')
  const [result, setResult] = useState<RunResult | null>(null)
  const resultsRef = useRef<HTMLElement | null>(null)

  useEffect(() => {
    if (!running) return
    setElapsed(0)
    const timer = window.setInterval(() => setElapsed((value) => value + 1), 1000)
    return () => window.clearInterval(timer)
  }, [running])

  useEffect(() => {
    if (result) {
      resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
  }, [result])

  const refreshWorkflows = useCallback(async () => {
    try {
      const list = await api.listWorkflows()
      setWorkflows(list)
      return list
    } catch {
      return []
    }
  }, [])

  useEffect(() => {
    void refreshWorkflows()
  }, [refreshWorkflows])

  const fixedIds = useMemo(
    () => new Set(nodes.filter(isFixedNode).map((node) => node.id)),
    [nodes],
  )

  const handleNodesChange: OnNodesChange<FlowNode> = useCallback(
    (changes) => {
      const allowed = changes.filter(
        (change) => !(change.type === 'remove' && fixedIds.has(change.id)),
      )
      onNodesChange(allowed)
    },
    [fixedIds, onNodesChange],
  )

  const onConnect = useCallback(
    (connection: Connection) => {
      setEdges((current) =>
        addEdge(
          {
            ...connection,
            markerEnd: { type: MarkerType.ArrowClosed },
          },
          current,
        ),
      )
    },
    [setEdges],
  )

  const selectedNode = nodes.find((node) => node.id === selectedId) ?? null

  function addNode(type: FlowNode['type'], data: NodeData) {
    const node = createNode(type, data, nodes)
    setNodes((current) => [...current, node])
    setSelectedId(node.id)
  }

  function addAgent(agent: Agent) {
    addNode('agent', {
      label: agent.name,
      agentId: agent.id,
      agentName: agent.name,
      provider: agent.provider,
      model: agent.model,
    })
  }

  function updateNodeData(id: string, patch: Partial<NodeData>) {
    setNodes((current) =>
      current.map((node) =>
        node.id === id ? { ...node, data: { ...node.data, ...patch } } : node,
      ),
    )
  }

  function deleteSelected() {
    if (!selectedNode || isFixedNode(selectedNode)) return
    setNodes((current) => current.filter((node) => node.id !== selectedNode.id))
    setEdges((current) =>
      current.filter((edge) => edge.source !== selectedNode.id && edge.target !== selectedNode.id),
    )
    setSelectedId(null)
  }

  function newWorkflow() {
    const graph = initialGraph()
    setNodes(graph.nodes)
    setEdges(graph.edges)
    setSelectedId(null)
    setWorkflowId(null)
    setLoadId('')
    setWorkflowName('Новая цепочка')
    setSaveMessage('')
    setSaveError('')
    setResult(null)
    setRunError('')
  }

  async function saveWorkflow() {
    if (!workflowName.trim()) {
      setSaveError('Укажите название цепочки')
      return
    }
    setSaveError('')
    setSaveMessage('')
    try {
      const graph = serializeGraph(nodes, edges)
      const saved =
        workflowId === null
          ? await api.createWorkflow(workflowName.trim(), graph)
          : await api.updateWorkflow(workflowId, workflowName.trim(), graph)
      setWorkflowId(saved.id)
      setLoadId(String(saved.id))
      await refreshWorkflows()
      setSaveMessage('Цепочка сохранена')
    } catch (error) {
      setSaveError(errorMessage(error))
    }
  }

  async function loadWorkflow() {
    if (!loadId) return
    setSaveError('')
    setSaveMessage('')
    try {
      const workflow = await api.getWorkflow(Number(loadId))
      setNodes(workflow.graph.nodes || [])
      setEdges(workflow.graph.edges || [])
      setWorkflowId(workflow.id)
      setWorkflowName(workflow.name)
      setSelectedId(null)
      setResult(null)
      setSaveMessage('Цепочка загружена')
    } catch (error) {
      setSaveError(errorMessage(error))
    }
  }

  async function uploadFiles(files: File[]) {
    setUploading(true)
    setRunError('')
    try {
      for (const file of files) {
        const uploadedFile = await api.uploadFile(file)
        setUploaded((current) => [...current, uploadedFile])
      }
    } catch (error) {
      setRunError(errorMessage(error))
    } finally {
      setUploading(false)
    }
  }

  async function run() {
    setRunning(true)
    setRunError('')
    setRunNotice('')
    setResult(null)
    try {
      const response = await api.run(
        serializeGraph(nodes, edges),
        prompt,
        uploaded.map((file) => file.id),
      )
      setResult(response)
      const failed = response.nodes.filter((node) => node.status === 'error')
      if (failed.length > 0) {
        setRunError(
          failed
            .map((node) => `«${node.label}»: ${node.error || 'неизвестная ошибка'}`)
            .join('\n'),
        )
      } else {
        setRunNotice(`Цепочка выполнена: узлов — ${response.nodes.length}, ошибок нет.`)
      }
    } catch (error) {
      setRunError(errorMessage(error))
    } finally {
      setRunning(false)
    }
  }

  return (
    <div className="workspace">
      <Palette
        agents={agents}
        onAddAgent={addAgent}
        onAddCondition={() =>
          addNode('condition', { label: 'Условие', mode: 'contains', pattern: '' })
        }
        onAddMerge={() => addNode('merge', { label: 'Слияние' })}
        onGoToAgents={onGoToAgents}
      />

      <section className="canvas-column">
        <div className="toolbar">
          <input
            className="toolbar__name"
            value={workflowName}
            onChange={(event) => setWorkflowName(event.target.value)}
            placeholder="Название цепочки"
          />
          <div className="toolbar__buttons">
            <button className="btn primary" onClick={saveWorkflow}>
              Сохранить
            </button>
            <button className="btn" onClick={newWorkflow}>
              Новая
            </button>
            <select
              className="toolbar__select"
              value={loadId}
              onChange={(event) => setLoadId(event.target.value)}
            >
              <option value="">Выбрать цепочку…</option>
              {workflows.map((workflow) => (
                <option key={workflow.id} value={workflow.id}>
                  {workflow.name}
                </option>
              ))}
            </select>
            <button className="btn" onClick={loadWorkflow} disabled={!loadId}>
              Загрузить
            </button>
          </div>
        </div>
        {(saveError || saveMessage) && (
          <div className={saveError ? 'toolbar-message error' : 'toolbar-message'}>
            {saveError || saveMessage}
          </div>
        )}

        <div className="canvas">
          <ReactFlow
            key={workflowId ?? 'new'}
            nodes={nodes}
            edges={edges}
            onNodesChange={handleNodesChange}
            onEdgesChange={onEdgesChange as OnEdgesChange<FlowEdge>}
            onConnect={onConnect}
            nodeTypes={nodeTypes}
            onNodeClick={(_, node) => setSelectedId(node.id)}
            onPaneClick={() => setSelectedId(null)}
            onNodesDelete={(deleted) => {
              if (deleted.some((node) => node.id === selectedId)) setSelectedId(null)
            }}
            deleteKeyCode={['Delete', 'Backspace']}
            fitView
            proOptions={{ hideAttribution: true }}
          >
            <Background gap={18} color="#d7deec" />
            <Controls />
            <MiniMap pannable zoomable />
          </ReactFlow>
        </div>
      </section>

      <aside className="sidebar">
        <Inspector
          selectedNode={selectedNode}
          agents={agents}
          onUpdateData={updateNodeData}
          onDelete={deleteSelected}
        />
        <RunPanel
          prompt={prompt}
          onPromptChange={setPrompt}
          uploaded={uploaded}
          onUploadFiles={uploadFiles}
          onRemoveFile={(id) => setUploaded((current) => current.filter((item) => item.id !== id))}
          uploading={uploading}
          running={running}
          elapsed={elapsed}
          runError={runError}
          onRun={run}
        />
        {result && <ResultsPanel result={result} panelRef={resultsRef} />}
      </aside>

      <Toasts
        running={running}
        elapsed={elapsed}
        runError={runError}
        runNotice={runNotice}
        onCloseError={() => setRunError('')}
        onCloseNotice={() => setRunNotice('')}
      />
    </div>
  )
}
