import type {
  Agent,
  AgentForm,
  FlowEdge,
  FlowNode,
  RunResult,
  Uploaded,
  Workflow,
  WorkflowSummary,
} from './types'

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  let response: Response
  try {
    response = await fetch(url, options)
  } catch (error) {
    const detail = error instanceof Error ? error.message : 'сетевая ошибка'
    throw new Error(
      `Не удалось связаться с сервером (${detail}). Проверьте, что бэкенд запущен на http://localhost:8000.`,
    )
  }
  if (!response.ok) {
    let message = `Ошибка ${response.status}`
    try {
      const data = await response.json()
      if (typeof data.detail === 'string') {
        message = data.detail
      } else if (data.detail) {
        message = JSON.stringify(data.detail)
      }
    } catch {
      const text = await response.text().catch(() => '')
      if (text) message = text
    }
    throw new Error(message)
  }
  return response.json() as Promise<T>
}

function jsonRequest(method: string, body: unknown): RequestInit {
  return {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  }
}

export const api = {
  listAgents: () => request<Agent[]>('/api/agents'),
  createAgent: (form: AgentForm) => request<Agent>('/api/agents', jsonRequest('POST', form)),
  updateAgent: (id: number, form: AgentForm) =>
    request<Agent>(`/api/agents/${id}`, jsonRequest('PUT', form)),
  deleteAgent: (id: number) => request<{ ok: boolean }>(`/api/agents/${id}`, { method: 'DELETE' }),

  listWorkflows: () => request<WorkflowSummary[]>('/api/workflows'),
  getWorkflow: (id: number) => request<Workflow>(`/api/workflows/${id}`),
  createWorkflow: (name: string, graph: { nodes: FlowNode[]; edges: FlowEdge[] }) =>
    request<Workflow>('/api/workflows', jsonRequest('POST', { name, graph })),
  updateWorkflow: (id: number, name: string, graph: { nodes: FlowNode[]; edges: FlowEdge[] }) =>
    request<Workflow>(`/api/workflows/${id}`, jsonRequest('PUT', { name, graph })),

  uploadFile: (file: File) => {
    const body = new FormData()
    body.append('file', file)
    return request<Uploaded>('/api/files', { method: 'POST', body })
  },
  run: (graph: { nodes: FlowNode[]; edges: FlowEdge[] }, prompt: string, fileIds: string[]) =>
    request<RunResult>('/api/run', jsonRequest('POST', { graph, prompt, file_ids: fileIds })),
}
