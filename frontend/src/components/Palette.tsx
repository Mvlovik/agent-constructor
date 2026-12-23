import type { Agent } from '../types'

type PaletteProps = {
  agents: Agent[]
  onAddAgent: (agent: Agent) => void
  onAddCondition: () => void
  onAddMerge: () => void
  onGoToAgents: () => void
}

export function Palette({ agents, onAddAgent, onAddCondition, onAddMerge, onGoToAgents }: PaletteProps) {
  return (
    <aside className="palette">
      <div className="palette__section-title">Узлы</div>
      <div className="palette__utility">
        <button className="palette-btn" onClick={onAddCondition}>
          Условие
        </button>
        <button className="palette-btn" onClick={onAddMerge}>
          Слияние
        </button>
      </div>
      <div className="palette__hint">
        <p>«Вход» и «Выход» уже на холсте.</p>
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
            <button
              className="palette-agent"
              key={agent.id}
              onClick={() => onAddAgent(agent)}
            >
              <span className="palette-agent__name">{agent.name}</span>
              <span className="palette-agent__meta">
                {agent.provider} · {agent.model}
              </span>
            </button>
          ))}
        </div>
      )}
    </aside>
  )
}
