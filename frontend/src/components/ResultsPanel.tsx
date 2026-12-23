import type { RefObject } from 'react'
import { STATUS_LABELS } from '../constants'
import type { RunResult } from '../types'

type ResultsPanelProps = {
  result: RunResult
  panelRef: RefObject<HTMLElement | null>
}

export function ResultsPanel({ result, panelRef }: ResultsPanelProps) {
  return (
    <section className="panel" ref={panelRef}>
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
            {node.output && <pre className="result-card__output">{node.output}</pre>}
          </div>
        ))}
      </div>
    </section>
  )
}
