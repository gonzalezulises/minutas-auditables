import { useEffect, useState } from 'react'
import { firstBroken, type Entry, type File } from './log.ts'

const VERBS = { propone: 'propuso', corrige: 'corrigió', aprueba: 'aprobó', descarta: 'descartó', reabre: 'volvió a abrir' }
const SHOWN = 6
const detail = ({ change }: Entry) => ('point' in change ? change.point.text : 'reason' in change ? change.reason : '')
/** Cambia el texto del segundo registro sin recalcular su huella, como haría quien edita el archivo a mano. */
const tamper = (file: File): File => ({
  ...file,
  log: file.log.map((e, i) => (i === 1 && 'point' in e.change ? { ...e, change: { ...e.change, point: { ...e.change.point, text: `${e.change.point.text} (alterado)` } } } : e)),
})

export function History({ file }: { file: File }) {
  const [altered, setAltered] = useState(false)
  const [all, setAll] = useState(false)
  const [broken, setBroken] = useState<number | null>(null)
  const shown = altered ? tamper(file) : file
  useEffect(() => {
    let live = true
    void firstBroken(altered ? tamper(file) : file).then((n) => live && setBroken(n))
    return () => void (live = false)
  }, [file, altered])
  const rows = shown.log.map((entry, i) => ({ entry, n: i + 1 })).reverse()
  const visible = rows.filter(({ n }, i) => all || i < SHOWN || n === broken)
  const wrong = broken ? visible.find(({ n }) => n === broken) : undefined

  return (
    <section className="history" aria-labelledby="registro">
      <div>
        <h2 id="registro">Registro de cambios</h2>
        <p>Cada huella se calcula con el registro anterior y con la transcripción. Si alguien cambia algo después, la cadena deja de coincidir.</p>
        <p role="status" className={broken ? 'flag' : 'ok'}>
          {broken ? `El registro ${broken} no coincide con su huella` : `${file.log.length} registros, cadena completa`}
        </p>
        <button type="button" className="ghost" onClick={() => setAltered(!altered)}>
          {altered ? 'Quitar la alteración' : 'Simular una alteración'}
        </button>
      </div>
      <div>
        <ol>
          {[...(wrong ? [wrong] : []), ...visible.filter((r) => r !== wrong)].map(({ entry, n }) => (
            <li key={n} className={n === broken ? 'broken' : ''}>
              <span className="n">{n}</span>
              <div>
                <b>
                  {entry.who === 'Propuesta' ? 'Propuesta inicial' : `${entry.who} ${VERBS[entry.change.action]}`}: punto {entry.change.id}
                </b>
                {detail(entry) && <p>{detail(entry)}</p>}
                {n === broken && altered && <p>Texto original: {detail(file.log[n - 1]!)}</p>}
              </div>
              <code title={entry.hash}>{entry.hash.slice(0, 8)}</code>
            </li>
          ))}
        </ol>
        {rows.length > SHOWN && (
          <button type="button" className="ghost" onClick={() => setAll(!all)}>
            {all ? 'Ver solo los últimos' : `Ver los ${rows.length} registros`}
          </button>
        )}
      </div>
    </section>
  )
}
