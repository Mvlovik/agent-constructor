import { useRef, type ChangeEvent } from 'react'
import type { Uploaded } from '../types'

type RunPanelProps = {
  prompt: string
  onPromptChange: (value: string) => void
  uploaded: Uploaded[]
  onUploadFiles: (files: File[]) => Promise<void>
  onRemoveFile: (id: string) => void
  uploading: boolean
  running: boolean
  elapsed: number
  runError: string
  onRun: () => void
}

export function RunPanel({
  prompt,
  onPromptChange,
  uploaded,
  onUploadFiles,
  onRemoveFile,
  uploading,
  running,
  elapsed,
  runError,
  onRun,
}: RunPanelProps) {
  const fileInputRef = useRef<HTMLInputElement>(null)

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? [])
    if (files.length > 0) {
      await onUploadFiles(files)
    }
    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  return (
    <section className="panel">
      <h3>Запуск</h3>
      <div className="field">
        <label>Запрос</label>
        <textarea
          rows={4}
          value={prompt}
          onChange={(event) => onPromptChange(event.target.value)}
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
          onChange={handleFileChange}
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
              <button type="button" title="Убрать вложение" onClick={() => onRemoveFile(file.id)}>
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
      <button className="btn primary wide" onClick={onRun} disabled={running || uploading}>
        {running ? `Выполняется… ${elapsed} с` : 'Запустить цепочку'}
      </button>
    </section>
  )
}
