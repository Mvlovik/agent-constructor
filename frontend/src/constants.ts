import type { AgentForm, Provider } from './types'

export const DEFAULT_MODELS: Record<Provider, string> = {
  deepseek: 'deepseek-chat',
  gemini: 'gemini-2.5-flash',
}

export const DEFAULT_BASE_URLS: Record<Provider, string> = {
  deepseek: 'https://api.deepseek.com',
  gemini: 'https://generativelanguage.googleapis.com',
}

export const EMPTY_AGENT_FORM: AgentForm = {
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

export const STATUS_LABELS: Record<string, string> = {
  done: 'выполнено',
  skipped: 'пропущено',
  error: 'ошибка',
}
