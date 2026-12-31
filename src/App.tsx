import { useEffect, useState, type ChangeEvent } from 'react'
import { z } from 'zod'
import proposal from '../ejemplos/propuesta.json'
import meeting from '../ejemplos/comite.txt?raw'
import { parseTranscript, pointSchema, type Transcript } from './contract.ts'
import { History } from './History.tsx'
import { append, fileSchema, firstBroken, replay, start, toMarkdown, type Change, type File } from './log.ts'
import { Point } from './Point.tsx'
import { issues } from './verify.ts'

const REVIEWER = 'Marta Salcedo'
const example = () => start(parseTranscript(meeting), z.array(pointSchema).parse(proposal), 'Propuesta')
const longDay = (day: string) => new Date(`${day}T12:00:00Z`).toLocaleDateString('es', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })

function download(name: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }))
  Object.assign(document.createElement('a'), { href: url, download: name }).click()
  setTimeout(() => URL.revokeObjectURL(url))
}

export function App() {
  const [file, setFile] = useState<File | null>(null)
  const [own, setOwn] = useState(false)
  const [line, setLine] = useState<number | null>(null)
  const [said, setSaid] = useState('')
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(0)
  useEffect(() => {
    void example().then((f) => {
      setFile(f)
      setSaved(f.log.length)
    })
  }, [])
  const unsaved = file !== null && file.log.length !== saved
  useEffect(() => {
    if (!unsaved) return
    const warn = (event: BeforeUnloadEvent) => event.preventDefault()
    addEventListener('beforeunload', warn)
    return () => removeEventListener('beforeunload', warn)
  }, [unsaved])
  if (!file) return <p className="wrap" role="status">Cargando la reunión</p>

  const { transcript } = file
  const reviewer = own ? transcript.people[0]! : REVIEWER
  const items = replay(file)
  const left = items.filter((i) => i.status === 'por revisar')
  const flagged = left.filter((i) => issues(i.point, transcript).length).length

  const act = async (change: Change, message: string) => {
    setFile(await append(file, reviewer, change))
    setSaid(message)
  }
  const show = (n: number) => {
    setLine(n === line ? null : n)
    // En pantallas angostas la transcripción está más abajo: el contexto se abre en el propio punto.
    if (matchMedia('(min-width: 821px)').matches) document.getElementById(`linea-${n}`)?.scrollIntoView({ block: 'nearest' })
  }
  const openFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.target
    try {
      const next = fileSchema.parse(JSON.parse(await input.files![0]!.text()))
      const broken = await firstBroken(next)
      if (broken) throw new Error(`el registro ${broken} no coincide con su huella`)
      const list = replay(next)
      setFile(next)
      setSaved(next.log.length)
      setSaid(`Minuta abierta: ${list.filter((i) => i.status !== 'por revisar').length} de ${list.length} puntos revisados`)
      setOwn(true)
      setLine(null)
      setError('')
    } catch (e) {
      setError(`No se abrió ese archivo: ${e instanceof z.ZodError || e instanceof SyntaxError ? 'no tiene el formato de una minuta' : (e as Error).message}.`)
    }
    input.value = ''
  }

  return (
    <>
      <header className="top">
        <div className="wrap">
          <div>
            <h1>Minutas auditables</h1>
            <p>
              {transcript.title} · {longDay(transcript.date)}
              {!own && ' · reunión ficticia'}
            </p>
          </div>
          <p className="score">
            <strong>
              {items.length - left.length} de {items.length}
            </strong>
            <span>puntos revisados{flagged > 0 && `, ${flagged} con observaciones`}</span>
          </p>
        </div>
      </header>

      <main className="wrap">
        <p className="intro">
          La IA propone la minuta y cada punto cita la frase que lo respalda. Tú, como {reviewer}, corriges y apruebas; el registro detecta cambios
          posteriores.{!own && ' Este ejemplo trae errores a propósito.'}
        </p>
        <div className="board">
          <section aria-labelledby="puntos">
            <h2 id="puntos">Puntos de la minuta</h2>
            <ol className="points">
              {items.map((item) => (
                <Point key={item.id} item={item} transcript={transcript} active={line === item.point.line} onShow={show} onChange={act} />
              ))}
            </ol>
          </section>
          <Lines transcript={transcript} line={line} />
        </div>

        <section className="close" aria-labelledby="cierre">
          <div>
            <h2 id="cierre">Minuta final</h2>
            <p>
              {left.length
                ? `${left.length === 1 ? 'Falta 1 punto' : `Faltan ${left.length} puntos`} por revisar.`
                : 'Todos los puntos están revisados. La minuta incluye los aprobados, sus citas y el sello del registro.'}
            </p>
          </div>
          <div className="acts">
            <button type="button" className="primary" disabled={left.length > 0} onClick={() => download('minuta.md', toMarkdown(file), 'text/markdown')}>
              Descargar la minuta
            </button>
            <button type="button" className="ghost" onClick={() => {
              download('minuta.json', JSON.stringify(file, null, 2), 'application/json')
              setSaved(file.log.length)
            }}>
              Guardar el avance
            </button>
            <label className="ghost">
              Abrir una minuta guardada
              <input type="file" accept="application/json,.json" className="sr" onChange={openFile} />
            </label>
          </div>
          {own && said.startsWith('Minuta abierta') && <p className="ok">{said}</p>}
          {error && <p className="flag" role="alert">{error}</p>}
        </section>

        <History file={file} />
      </main>
      <p className="sr" role="status">{said}</p>
      <footer className="wrap foot">
        <p>
          Demo de <a href="https://gonzalezulises.github.io/">Ulises González</a> ·{' '}
          <a href="https://github.com/gonzalezulises/minutas-auditables">Código en GitHub</a>
        </p>
        <p>En la demo, la propuesta está escrita de antemano. El programa completo la redacta con Claude. Los archivos que abras no salen del navegador.</p>
      </footer>
    </>
  )
}

function Lines({ transcript, line }: { transcript: Transcript; line: number | null }) {
  return (
    <section className="speech" aria-labelledby="dicho">
      <h2 id="dicho">Transcripción</h2>
      <ol tabIndex={0} aria-labelledby="dicho">
        {transcript.lines.map((l, i) => (
          <li key={i} id={`linea-${i + 1}`} className={line === i + 1 ? 'on' : ''} aria-current={line === i + 1 || undefined}>
            <time>{l.time}</time>
            <div>
              <b>{l.who}</b>
              <p>{l.text}</p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  )
}
