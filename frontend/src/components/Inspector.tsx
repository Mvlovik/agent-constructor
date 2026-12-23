import type { Agent, ConditionMode, FlowNode, NodeData } from '../types'

type InspectorProps = {
  selectedNode: FlowNode | null
  agents: Agent[]
  onUpdateData: (id: string, patch: Partial<NodeData>) => void
  onDelete: () => void
}

export function Inspector({ selectedNode, agents, onUpdateData, onDelete }: InspectorProps) {
  const linkedAgent =
    selectedNode?.type === 'agent'
      ? agents.find((agent) => agent.id === Number(selectedNode.data.agentId))
      : undefined
  const fixed = selectedNode?.type === 'input' || selectedNode?.type === 'output'

  return (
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
                <div className="error-box">
                  Агент не найден в библиотеке — удалите узел или обновите цепочку.
                </div>
              )}
              <div className="muted small">
                Параметры агента меняются во вкладке «Агенты». Входящие ветки объединяются в один
                текст.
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
                    onUpdateData(selectedNode.id, {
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
                    onUpdateData(selectedNode.id, { pattern: event.target.value })
                  }
                  placeholder="Например: срочно"
                />
              </div>
              <div className="muted small">
                Выход «да» срабатывает при совпадении, «нет» — иначе. Текст в обе ветки передаётся
                без изменений.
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

          {!fixed && (
            <button className="btn danger" onClick={onDelete}>
              Удалить узел
            </button>
          )}
        </div>
      )}
    </section>
  )
}
