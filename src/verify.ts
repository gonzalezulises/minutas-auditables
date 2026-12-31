import type { Point, Transcript } from './contract.ts'

const WEEKDAYS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado']
const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
const flat = (text: string) => text.replace(/\s+/g, ' ').trim().toLowerCase()
const figures = (text: string) => text.match(/\d+(?:[.,]\d+)*/g) ?? []
const has = (text: string, word: string) => new RegExp(`(?<![\\p{L}\\d])${word}(?![\\p{L}\\d])`, 'u').test(text)

/** La fecha tiene respaldo si la cita dice el día y el mes, o el próximo día de la semana contado desde la reunión. */
function dateIsQuoted(due: string, quote: string, meeting: string): boolean {
  const date = new Date(`${due}T00:00:00Z`)
  const text = flat(quote)
  if (has(text, `${date.getUTCDate()} de ${MONTHS[date.getUTCMonth()]}`)) return true
  const days = (date.getTime() - Date.parse(`${meeting}T00:00:00Z`)) / 86_400_000
  return days >= 1 && days <= 7 && has(text, WEEKDAYS[date.getUTCDay()]!)
}

/** Lo que impide aprobar un punto. Una lista vacía significa que todo lo que afirma está en la transcripción. */
export function issues(point: Point, transcript: Transcript): string[] {
  const line = transcript.lines[point.line - 1]
  const quoted = Boolean(line && point.quote.trim() && flat(line.text).includes(flat(point.quote)))
  const found: string[] = []
  if (!quoted) found.push('La cita no aparece en la transcripción')
  else {
    const said: string[] = figures(point.quote)
    const missing = figures(point.text).filter((f) => !said.includes(f))
    if (missing.length) found.push(`La cita no dice «${missing.join('», «')}»`)
    if (point.due && !dateIsQuoted(point.due, point.quote, transcript.date)) found.push('La cita no dice esa fecha')
  }
  if (point.kind === 'compromiso' && !point.owner) found.push('Falta el responsable')
  if (point.kind === 'compromiso' && !point.due) found.push('Falta la fecha')
  if (point.owner && !transcript.people.includes(point.owner)) found.push('El responsable no estuvo en la reunión')
  return found
}
