import { useRef, useState, type FormEvent, type MouseEvent } from 'react'
import type { Point as PointData, Transcript } from './contract.ts'
import type { Change, Item } from './log.ts'
import { issues } from './verify.ts'

/** El segundo clic de un doble clic caería en el botón que acaba de aparecer en el mismo lugar. */
const once = (event: MouseEvent) => {
  if (event.detail < 2) return
  event.preventDefault()
  event.stopPropagation()
}

type Props = { item: Item; transcript: Transcript; active: boolean; onShow: (line: number) => void; onChange: (change: Change, message: string) => Promise<void> }
const shortDay = (day: string) => new Date(`${day}T12:00:00Z`).toLocaleDateString('es', { day: 'numeric', month: 'long', timeZone: 'UTC' })

export function Point({ item, transcript, active, onShow, onChange }: Props) {
  const { id, point, status } = item
  const [mode, setMode] = useState<'read' | 'edit' | 'drop'>('read')
  const heading = useRef<HTMLHeadingElement>(null)
  const found = issues(point, transcript)
  const problems = status === 'descartado' ? [] : found
  const line = transcript.lines[point.line - 1]
  const invented = found.includes('La cita no aparece en la transcripción')

  // El botón pulsado desaparece al cambiar de estado; el foco vuelve al título del punto.
  const go = (next: typeof mode) => {
    setMode(next)
    if (next === 'read') requestAnimationFrame(() => heading.current?.focus({ preventScroll: true }))
  }
  const act = async (change: Change, message: string) => {
    await onChange(change, `Punto ${id}: ${message}`)
    go('read')
  }

  return (
    <li className={`point ${status === 'por revisar' ? '' : 'done'}`}>
      <p className="meta">
        <span>Punto {id} · {point.kind}</span>
        <span className={status === 'aprobado' ? 'ok' : problems.length ? 'flag' : ''}>
          {status === 'por revisar' ? (problems.length ? 'Con observaciones' : 'Por revisar') : `${status} por ${item.by}`}
        </span>
      </p>
      <h3 ref={heading} tabIndex={-1}>{point.text}</h3>
      {(point.owner || point.due) && <p className="who">{[point.owner, point.due && shortDay(point.due)].filter(Boolean).join(' · ')}</p>}
      {mode !== 'edit' && (
        <>
          {invented || !line ? (
            <p className="quote">«{point.quote}»</p>
          ) : (
            <button type="button" className="quote" aria-pressed={active} onClick={() => onShow(point.line)}>
              «{point.quote}» <span>{line.who}, {line.time}</span>
            </button>
          )}
          {active && !invented && (
            <ol className="context" aria-label="Lo que se dijo alrededor">
              {transcript.lines.slice(Math.max(0, point.line - 2), point.line + 1).map((l) => (
                <li key={l.time} className={l === line ? 'on' : ''}><b>{l.who}</b> {l.text}</li>
              ))}
            </ol>
          )}
          {problems.length > 0 && <ul className="problems">{problems.map((p) => <li key={p}>{p}</li>)}</ul>}
          {item.reason && <p className="who">Motivo: {item.reason}</p>}
        </>
      )}
      {mode === 'read' && (
        <div className="acts" onClickCapture={once}>
          {status === 'por revisar' && !problems.length && (
            <button type="button" className="primary" onClick={() => act({ action: 'aprueba', id }, 'aprobado')}>Aprobar</button>
          )}
          {status !== 'descartado' && (
            <button type="button" className="ghost" onClick={() => go('edit')}>Corregir</button>
          )}
          {status === 'por revisar' && <button type="button" className="ghost" onClick={() => go('drop')}>Descartar</button>}
          {status === 'descartado' && (
            <button type="button" className="ghost" onClick={() => act({ action: 'reabre', id }, 'abierto de nuevo')}>Volver a abrir</button>
          )}
        </div>
      )}
      {mode === 'edit' && (
        <Edit point={point} transcript={transcript} onCancel={() => go('read')} onSave={(p) => (JSON.stringify(p) === JSON.stringify(point) ? go('read') : act({ action: 'corrige', id, point: p }, 'corregido'))} />
      )}
      {mode === 'drop' && <Drop onCancel={() => go('read')} onSave={(reason) => act({ action: 'descarta', id, reason }, 'descartado')} />}
    </li>
  )
}

type EditProps = { point: PointData; transcript: Transcript; onCancel: () => void; onSave: (point: PointData) => void }
function Edit({ point, transcript, onCancel, onSave }: EditProps) {
  const [draft, setDraft] = useState(point)
  const set = (change: Partial<PointData>) => setDraft({ ...draft, ...change })
  const valid = transcript.lines[draft.line - 1]?.text.includes(draft.quote)
  const problems = issues(draft, transcript)
  const submit = (event: FormEvent) => {
    event.preventDefault()
    onSave({ ...draft, text: draft.text.trim() })
  }
  return (
    <form onSubmit={submit}>
      <label>
        Texto
        <textarea autoFocus required rows={2} value={draft.text} onChange={(e) => set({ text: e.target.value })} />
      </label>
      <label>
        Frase que lo respalda
        <select
          value={valid ? draft.line : ''}
          onChange={(e) => set({ line: Number(e.target.value), quote: transcript.lines[Number(e.target.value) - 1]!.text })}
        >
          {!valid && <option value="" disabled>Elige una frase</option>}
          {transcript.lines.map((l, i) => (
            <option key={i} value={i + 1}>{`${l.time} ${l.who}: ${l.text}`}</option>
          ))}
        </select>
      </label>
      {valid && <p className="who">«{draft.quote}»</p>}
      <div className="pair">
        <label>
          Responsable
          <select value={draft.owner ?? ''} onChange={(e) => set({ owner: e.target.value || null })}>
            <option value="">Sin responsable</option>
            {transcript.people.map((p) => <option key={p}>{p}</option>)}
          </select>
        </label>
        <label>
          Fecha
          <input type="date" value={draft.due ?? ''} onChange={(e) => set({ due: e.target.value || null })} />
        </label>
      </div>
      <div role="status">
        {problems.length ? <ul className="problems">{problems.map((p) => <li key={p}>{p}</li>)}</ul> : <p className="ok">Tiene respaldo en la transcripción</p>}
      </div>
      <div className="acts">
        <button className="primary">Guardar</button>
        <button type="button" className="ghost" onClick={onCancel}>Cancelar</button>
      </div>
    </form>
  )
}

function Drop({ onCancel, onSave }: { onCancel: () => void; onSave: (reason: string) => void }) {
  const [reason, setReason] = useState('')
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        if (reason.trim()) onSave(reason.trim())
      }}
    >
      <label>
        Motivo para descartarlo
        <input autoFocus required pattern=".*\S.*" value={reason} onChange={(e) => setReason(e.target.value)} />
      </label>
      <div className="acts">
        <button className="primary">Descartar el punto</button>
        <button type="button" className="ghost" onClick={onCancel}>Cancelar</button>
      </div>
    </form>
  )
}
