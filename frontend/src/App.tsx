import { useCallback, useEffect, useRef, useState } from 'react'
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
import { api } from './api'
import { nodeTypes } from './nodes'
import type {
  Agent,
  AgentForm,
  ConditionMode,
  FlowEdge,
  FlowNode,
  NodeData,
  Provider,
  RunResult,
  Uploaded,
  WorkflowSummary,
} from './types'

const DEFAULT_MODELS: Record<Provider, string> = {
  deepseek: 'deepseek-chat',
  gemini: 'gemini-2.5-flash',
}

const DEFAULT_BASE_URLS: Record<Provider, string> = {
  deepseek: 'https://api.deepseek.com',
  gemini: 'https://generativelanguage.googleapis.com',
}

const EMPTY_AGENT_FORM: AgentForm = {
  name: '',
  description: '',
  provider: 'deepseek',
  base_url: '',
  api_token: '',
  model: DEFAULT_MODELS.deepseek,
  reasoning: false,
  system_prompt: '',
  temperature: 0.7,
}

const STATUS_LABELS: Record<string, string> = {
  done: 'выполнено',
  skipped: 'пропущено',
  error: 'ошибка',
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

function initialGraph(): { nodes: FlowNode[]; edges: FlowEdge[] } {
  return {
    nodes: [
      { id: 'input-1', type: 'input', position: { x: 80, y: 170 }, data: { label: 'Вход' } },
      { id: 'output-1', type: 'output', position: { x: 760, y: 170 }, data: { label: 'Выход' } },
    ],
    edges: [],
  }
}

function serializeGraph(nodes: FlowNode[], edges: FlowEdge[]) {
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

function App() {
  const [tab, setTab] = useState<'constructor' | 'agents'>('constructor')
  const [agents, setAgents] = useState<Agent[]>([])
  const [loadError, setLoadError] = useState('')

  const reloadAgents = useCallback(async () => {
    try {
      setAgents(await api.listAgents())
      setLoadError('')
    } catch (error) {
      setLoadError(`Не удалось загрузить агентов: ${errorMessage(error)}`)
    }
  }, [])

  useEffect(() => {
    void reloadAgents()
  }, [reloadAgents])

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">Агентный конструктор</div>
        <nav className="tabs">
          <button
            className={`tab ${tab === 'constructor' ? 'active' : ''}`}
            onClick={() => setTab('constructor')}
          >
            Конструктор
          </button>
          <button
            className={`tab ${tab === 'agents' ? 'active' : ''}`}
            onClick={() => setTab('agents')}
          >
            Агенты <span className="tab__count">{agents.length}</span>
          </button>
        </nav>
      </header>

      {loadError && <div className="global-error">{loadError}</div>}

      {tab === 'agents' ? (
        <AgentsPage agents={agents} onChanged={reloadAgents} />
      ) : (
        <ConstructorPage agents={agents} onGoToAgents={() => setTab('agents')} />
      )}
    </div>
  )
}

function AgentsPage({ agents, onChanged }: { agents: Agent[]; onChanged: () => Promise<void> }) {
  const [form, setForm] = useState<AgentForm>(EMPTY_AGENT_FORM)
  const [editingId, setEditingId] = useState<number | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  function update<K extends keyof AgentForm>(key: K, value: AgentForm[K]) {
    setForm((prev) => ({ ...prev, [key]: value }))
  }

  function changeProvider(provider: Provider) {
    setForm((prev) => ({
      ...prev,
      provider,
      model:
        !prev.model || prev.model === DEFAULT_MODELS[prev.provider]
          ? DEFAULT_MODELS[provider]
          : prev.model,
    }))
  }

  function resetForm() {
    setForm(EMPTY_AGENT_FORM)
    setEditingId(null)
    setError('')
  }

  function startEdit(agent: Agent) {
    setEditingId(agent.id)
    setForm({
      name: agent.name,
      description: agent.description,
      provider: agent.provider,
      base_url: agent.base_url,
      api_token: '',
      model: agent.model,
      reasoning: agent.reasoning,
      system_prompt: agent.system_prompt,
      temperature: agent.temperature,
    })
    setError('')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    if (!form.name.trim() || !form.model.trim()) {
      setError('Укажите имя агента и модель')
      return
    }
    setSaving(true)
    setError('')
    try {
      if (editingId === null) {
        await api.createAgent(form)
      } else {
        await api.updateAgent(editingId, form)
      }
      await onChanged()
      resetForm()
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  async function remove(agent: Agent) {
    if (!window.confirm(`Удалить агента «${agent.name}»?`)) return
    try {
      await api.deleteAgent(agent.id)
      if (editingId === agent.id) resetForm()
      await onChanged()
    } catch (err) {
      setError(errorMessage(err))
    }
  }

  const editingAgent = agents.find((agent) => agent.id === editingId)

  return (
    <main className="page">
      <div className="agents-layout">
        <section className="card">
          <h2>{editingId === null ? 'Новый агент' : 'Редактирование агента'}</h2>
          <form onSubmit={submit}>
            <div className="field">
              <label>Имя *</label>
              <input
                value={form.name}
                onChange={(event) => update('name', event.target.value)}
                placeholder="Например, Аналитик"
              />
            </div>

            <div className="field">
              <label>Описание</label>
              <input
                value={form.description}
                onChange={(event) => update('description', event.target.value)}
                placeholder="Что делает агент"
              />
            </div>

            <div className="field-row">
              <div className="field">
                <label>Провайдер</label>
                <select
                  value={form.provider}
                  onChange={(event) => changeProvider(event.target.value as Provider)}
                >
                  <option value="deepseek">DeepSeek API</option>
                  <option value="gemini">Gemini API</option>
                </select>
              </div>
              <div className="field">
                <label>Модель *</label>
                <input
                  value={form.model}
                  onChange={(event) => update('model', event.target.value)}
                  placeholder={DEFAULT_MODELS[form.provider]}
                />
              </div>
            </div>

            <div className="field">
              <label>Base URL</label>
              <input
                value={form.base_url}
                onChange={(event) => update('base_url', event.target.value)}
                placeholder={`По умолчанию: ${DEFAULT_BASE_URLS[form.provider]}`}
              />
            </div>

            <div className="field">
              <label>API-токен {editingId !== null && editingAgent?.has_token ? '(задан)' : ''}</label>
              <input
                type="password"
                value={form.api_token}
                onChange={(event) => update('api_token', event.target.value)}
                placeholder={
                  editingId !== null ? 'Оставьте пустым, чтобы не менять' : 'Ключ доступа к API'
                }
                autoComplete="off"
              />
            </div>

            <div className="field-row">
              <div className="field">
                <label>Температура</label>
                <input
                  type="number"
                  min={0}
                  max={2}
                  step={0.1}
                  value={form.temperature}
                  onChange={(event) => update('temperature', Number(event.target.value))}
                />
              </div>
              <label className="checkbox-field">
                <input
                  type="checkbox"
                  checked={form.reasoning}
                  onChange={(event) => update('reasoning', event.target.checked)}
                />
                <span>Режим рассуждения</span>
              </label>
            </div>

            <div className="field">
              <label>Системный промпт</label>
              <textarea
                rows={5}
                value={form.system_prompt}
                onChange={(event) => update('system_prompt', event.target.value)}
                placeholder="Роль и инструкции агента"
              />
            </div>

            {error && <div className="error-box">{error}</div>}

            <div className="button-row">
              <button className="btn primary" type="submit" disabled={saving}>
                {saving ? 'Сохранение…' : editingId === null ? 'Добавить агента' : 'Сохранить'}
              </button>
              {editingId !== null && (
                <button className="btn" type="button" onClick={resetForm}>
                  Отмена
                </button>
              )}
            </div>
          </form>
        </section>

        <section className="agents-list">
          <h2>Библиотека агентов</h2>
          {agents.length === 0 && (
            <div className="empty-state">
              Агентов пока нет. Добавьте первого агента слева — после этого он появится в палитре
              конструктора.
            </div>
          )}
          {agents.map((agent) => (
            <article className="card agent-card" key={agent.id}>
              <div className="agent-card__head">
                <div>
                  <div className="agent-card__name">{agent.name}</div>
                  {agent.description && <div className="muted">{agent.description}</div>}
                </div>
                <span className={`badge badge--${agent.provider}`}>{agent.provider}</span>
              </div>
              <dl className="meta">
                <div>
                  <dt>Модель</dt>
                  <dd>{agent.model}</dd>
                </div>
                <div>
                  <dt>Base URL</dt>
                  <dd>{agent.base_url || DEFAULT_BASE_URLS[agent.provider]}</dd>
                </div>
                <div>
                  <dt>Рассуждение</dt>
                  <dd>{agent.reasoning ? 'включено' : 'выключено'}</dd>
                </div>
                <div>
                  <dt>Токен</dt>
                  <dd>{agent.has_token ? 'задан' : 'не задан'}</dd>
                </div>
              </dl>
              {agent.system_prompt && (
                <div className="prompt-preview">
                  <span className="muted">Системный промпт:</span> {agent.system_prompt}
                </div>
              )}
              <div className="button-row">
                <button className="btn" onClick={() => startEdit(agent)}>
                  Редактировать
                </button>
                <button className="btn danger" onClick={() => remove(agent)}>
                  Удалить
                </button>
              </div>
            </article>
          ))}
        </section>
      </div>
    </main>
  )
}

function ConstructorPage({ agents, onGoToAgents }: { agents: Agent[]; onGoToAgents: () => void }) {
  const initial = initialGraph()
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
  const fileInputRef = useRef<HTMLInputElement>(null)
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

  function addNode(type: string, data: NodeData) {
    const id = `${type}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
    const position = {
      x: 260 + ((nodes.length * 47) % 260),
      y: 70 + ((nodes.length * 61) % 260),
    }
    setNodes((current) => [...current, { id, type, position, data }])
    setSelectedId(id)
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
    if (!selectedId) return
    setNodes((current) => current.filter((node) => node.id !== selectedId))
    setEdges((current) =>
      current.filter((edge) => edge.source !== selectedId && edge.target !== selectedId),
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

  async function handleFileUpload(event: React.ChangeEvent<HTMLInputElement>) {
    const files = event.target.files
    if (!files || files.length === 0) return
    setUploading(true)
    setRunError('')
    try {
      for (const file of Array.from(files)) {
        const uploadedFile = await api.uploadFile(file)
        setUploaded((current) => [...current, uploadedFile])
      }
    } catch (error) {
      setRunError(errorMessage(error))
    } finally {
      setUploading(false)
      if (fileInputRef.current) fileInputRef.current.value = ''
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

  const linkedAgent =
    selectedNode?.type === 'agent'
      ? agents.find((agent) => agent.id === Number(selectedNode.data.agentId))
      : undefined

  return (
    <div className="workspace">
      <aside className="palette">
        <div className="palette__section-title">Узлы</div>
        <div className="palette__utility">
          <button className="palette-btn" onClick={() => addNode('input', { label: 'Вход' })}>
            Вход
          </button>
          <button
            className="palette-btn"
            onClick={() =>
              addNode('condition', {
                label: 'Условие',
                mode: 'contains',
                pattern: '',
              })
            }
          >
            Условие
          </button>
          <button className="palette-btn" onClick={() => addNode('merge', { label: 'Слияние' })}>
            Слияние
          </button>
          <button className="palette-btn" onClick={() => addNode('output', { label: 'Выход' })}>
            Выход
          </button>
        </div>

        <div className="palette__section-title">Мои агенты</div>
        {agents.length === 0 ? (
          <div className="palette__hint">
            <p>Библиотека пуста.</p>
            <button className="btn primary small" onClick={onGoToAgents}>
              Добавить агента
            </button>
          </div>
        ) : (
          <div className="palette__agents">
            {agents.map((agent) => (
              <button className="palette-agent" key={agent.id} onClick={() => addAgent(agent)}>
                <span className="palette-agent__name">{agent.name}</span>
                <span className="palette-agent__meta">
                  {agent.provider} · {agent.model}
                </span>
              </button>
            ))}
          </div>
        )}
      </aside>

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
            onNodesChange={onNodesChange as OnNodesChange<FlowNode>}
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
        <section className="panel">
          <h3>Инспектор узла</h3>
          {!selectedNode && <div className="muted">Выберите узел на холсте.</div>}

          {selectedNode && (
            <div className="inspector">
              <div className="inspector__type">Тип: {selectedNode.type}</div>

              {selectedNode.type === 'agent' && (
                <>
                  {linkedAgent ? (
                    <dl className="meta">
                      <div>
                        <dt>Агент</dt>
                        <dd>{linkedAgent.name}</dd>
                      </div>
                      <div>
                        <dt>Провайдер</dt>
                        <dd>{linkedAgent.provider}</dd>
                      </div>
                      <div>
                        <dt>Модель</dt>
                        <dd>{linkedAgent.model}</dd>
                      </div>
                      <div>
                        <dt>Рассуждение</dt>
                        <dd>{linkedAgent.reasoning ? 'включено' : 'выключено'}</dd>
                      </div>
                    </dl>
                  ) : (
                    <div className="error-box">Агент не найден в библиотеке — удалите узел или обновите цепочку.</div>
                  )}
                  <div className="muted small">
                    Параметры агента меняются во вкладке «Агенты». Входящие ветки объединяются в
                    один текст.
                  </div>
                </>
              )}

              {selectedNode.type === 'condition' && (
                <>
                  <div className="field">
                    <label>Режим проверки</label>
                    <select
                      value={selectedNode.data.mode ?? 'contains'}
                      onChange={(event) =>
                        updateNodeData(selectedNode.id, {
                          mode: event.target.value as ConditionMode,
                        })
                      }
                    >
                      <option value="contains">содержит</option>
                      <option value="not_contains">не содержит</option>
                      <option value="regex">регулярное выражение</option>
                    </select>
                  </div>
                  <div className="field">
                    <label>Шаблон</label>
                    <input
                      value={String(selectedNode.data.pattern ?? '')}
                      onChange={(event) =>
                        updateNodeData(selectedNode.id, { pattern: event.target.value })
                      }
                      placeholder="Например: срочно"
                    />
                  </div>
                  <div className="muted small">
                    Выход «да» срабатывает при совпадении, «нет» — иначе. Текст в обе ветки
                    передаётся без изменений.
                  </div>
                </>
              )}

              {selectedNode.type === 'input' && (
                <div className="muted small">
                  Точка входа цепочки. Запрос и вложения задаются в блоке «Запуск».
                </div>
              )}
              {selectedNode.type === 'merge' && (
                <div className="muted small">
                  Объединяет тексты всех активных входящих веток с подписями узлов-источников.
                </div>
              )}
              {selectedNode.type === 'output' && (
                <div className="muted small">Финальный результат цепочки.</div>
              )}

              <button className="btn danger" onClick={deleteSelected}>
                Удалить узел
              </button>
            </div>
          )}
        </section>

        <section className="panel">
          <h3>Запуск</h3>
          <div className="field">
            <label>Запрос</label>
            <textarea
              rows={4}
              value={prompt}
              onChange={(event) => setPrompt(event.target.value)}
              placeholder="Введите запрос для цепочки"
            />
          </div>
          <div className="field">
            <label>Вложения (текст, PDF, изображения)</label>
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept=".txt,.md,.csv,.json,.pdf,.py,.js,.ts,.tsx,.html,.css,image/*"
              onChange={handleFileUpload}
              disabled={uploading}
            />
          </div>
          {uploading && <div className="muted small">Загрузка файлов…</div>}
          {uploaded.length > 0 && (
            <div className="file-chips">
              {uploaded.map((file) => (
                <span className="file-chip" key={file.id}>
                  <span>
                    {file.kind === 'image' ? '🖼' : file.kind === 'pdf' ? '📄' : '📝'} {file.filename}
                  </span>
                  <button
                    type="button"
                    title="Убрать вложение"
                    onClick={() =>
                      setUploaded((current) => current.filter((item) => item.id !== file.id))
                    }
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>
          )}
          {running && (
            <div className="run-status" role="status">
              Выполняется запрос к нейросети… прошло {elapsed} с.
              <br />
              <span className="muted">Ответ может занять до нескольких минут.</span>
            </div>
          )}
          {runError && (
            <div className="error-box" role="alert">
              {runError}
            </div>
          )}
          <button className="btn primary wide" onClick={run} disabled={running || uploading}>
            {running ? `Выполняется… ${elapsed} с` : 'Запустить цепочку'}
          </button>
        </section>

        {result && (
          <section className="panel" ref={resultsRef}>
            <h3>Результаты</h3>
            {result.final.length === 0 && (
              <div className="muted small">
                Финальный результат не получен. Проверьте связи и ошибки узлов.
              </div>
            )}
            {result.final.map((item) => (
              <div className="final-card" key={item.nodeId}>
                <div className="final-card__label">{item.label}</div>
                <pre>{item.text || '—'}</pre>
              </div>
            ))}

            <div className="results-list">
              {result.nodes.map((node) => (
                <div className={`result-card result-card--${node.status}`} key={node.id}>
                  <div className="result-card__head">
                    <span className="result-card__label">{node.label}</span>
                    <span className={`status status--${node.status}`}>
                      {STATUS_LABELS[node.status] ?? node.status}
                    </span>
                  </div>
                  {node.type === 'condition' && node.status === 'done' && (
                    <div className="muted small">Ветка: {node.cond ? 'да' : 'нет'}</div>
                  )}
                  {node.error && <div className="result-card__error">{node.error}</div>}
                  {node.reasoning && (
                    <details className="reasoning">
                      <summary>Размышления</summary>
                      <pre>{node.reasoning}</pre>
                    </details>
                  )}
                  {node.output && (
                    <pre className="result-card__output">{node.output}</pre>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}
      </aside>

      {running && (
        <div className="toast toast--info" role="status">
          <span className="toast__spinner" aria-hidden="true" />
          <div>
            <strong>Цепочка выполняется…</strong>
            <div className="toast__text">
              Прошло {elapsed} с. Запрос к нейросети может занять несколько минут.
            </div>
          </div>
        </div>
      )}
      {!running && runError && (
        <div className="toast toast--error" role="alert">
          <div>
            <strong>Ошибка</strong>
            <div className="toast__text">{runError}</div>
          </div>
          <button className="toast__close" onClick={() => setRunError('')} title="Закрыть">
            ×
          </button>
        </div>
      )}
      {!running && !runError && runNotice && (
        <div className="toast toast--success" role="status">
          <div>
            <strong>Готово</strong>
            <div className="toast__text">{runNotice}</div>
          </div>
          <button className="toast__close" onClick={() => setRunNotice('')} title="Закрыть">
            ×
          </button>
        </div>
      )}
    </div>
  )
}

export default App
