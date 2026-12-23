import { useCallback, useEffect, useState } from 'react'
import { api } from './api'
import { AgentsPage } from './pages/AgentsPage'
import { ConstructorPage } from './pages/ConstructorPage'
import type { Agent } from './types'
import { errorMessage } from './utils'

export default function App() {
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
