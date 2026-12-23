type ToastsProps = {
  running: boolean
  elapsed: number
  runError: string
  runNotice: string
  onCloseError: () => void
  onCloseNotice: () => void
}

export function Toasts({ running, elapsed, runError, runNotice, onCloseError, onCloseNotice }: ToastsProps) {
  return (
    <>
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
          <button className="toast__close" onClick={onCloseError} title="Закрыть">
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
          <button className="toast__close" onClick={onCloseNotice} title="Закрыть">
            ×
          </button>
        </div>
      )}
    </>
  )
}
