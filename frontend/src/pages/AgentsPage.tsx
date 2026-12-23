import { useState, type FormEvent } from 'react'
import { api } from '../api'
import { DEFAULT_BASE_URLS, DEFAULT_MODELS, EMPTY_AGENT_FORM } from '../constants'
import type { Agent, AgentForm, Provider } from '../types'
import { errorMessage } from '../utils'

type AgentsPageProps = {
  agents: Agent[]
  onChanged: () => Promise<void>
}

export function AgentsPage({ agents, onChanged }: AgentsPageProps) {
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

  async function submit(event: FormEvent) {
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
