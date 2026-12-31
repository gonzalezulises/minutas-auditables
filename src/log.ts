import { z } from 'zod'
import { pointSchema, transcriptSchema, type Transcript } from './contract.ts'
import { issues } from './verify.ts'

const change = z.discriminatedUnion('action', [
  z.object({ action: z.literal('propone'), id: z.number().int(), point: pointSchema }),
  z.object({ action: z.literal('corrige'), id: z.number().int(), point: pointSchema }),
  z.object({ action: z.literal('aprueba'), id: z.number().int() }),
  z.object({ action: z.literal('descarta'), id: z.number().int(), reason: z.string().trim().min(1) }),
  z.object({ action: z.literal('reabre'), id: z.number().int() }),
])
export type Change = z.infer<typeof change>
const entrySchema = z.object({ at: z.string(), who: z.string(), change, hash: z.string() })
export type Entry = z.infer<typeof entrySchema>
export const fileSchema = z.object({ transcript: transcriptSchema, log: z.array(entrySchema) })
export type File = z.infer<typeof fileSchema>

export type Status = 'por revisar' | 'aprobado' | 'descartado'
export type Item = { id: number; point: z.infer<typeof pointSchema>; status: Status; by: string; reason?: string }

async function sha256(text: string): Promise<string> {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, '0')).join('')
}
/** La primera huella parte de la transcripción: cambiar una frase de la reunión también rompe la cadena. */
const seed = (transcript: Transcript) => sha256(JSON.stringify(transcriptSchema.parse(transcript)))
const seal = (previous: string, { at, who, change: c }: Omit<Entry, 'hash'>) => sha256(JSON.stringify([previous, at, who, change.parse(c)]))

/** El estado de la minuta sale siempre de recorrer el registro; no se guarda aparte. */
export function replay({ transcript, log }: File): Item[] {
  const items = new Map<number, Item>()
  for (const { who, change: c } of log) {
    const item = items.get(c.id)
    if (c.action === 'propone') {
      if (item) throw new Error(`El punto ${c.id} ya existe`)
      items.set(c.id, { id: c.id, point: c.point, status: 'por revisar', by: who })
      continue
    }
    if (!item) throw new Error(`El punto ${c.id} no existe`)
    if (c.action === 'aprueba') {
      if (item.status !== 'por revisar') throw new Error(`El punto ${c.id} ya está ${item.status}`)
      if (issues(item.point, transcript).length) throw new Error(`El punto ${c.id} tiene observaciones sin resolver`)
      items.set(c.id, { ...item, status: 'aprobado', by: who })
    } else if (c.action === 'descarta') items.set(c.id, { ...item, status: 'descartado', by: who, reason: c.reason })
    else items.set(c.id, { id: c.id, point: c.action === 'corrige' ? c.point : item.point, status: 'por revisar', by: who })
  }
  return [...items.values()]
}

export async function append(file: File, who: string, change: Change, at = new Date().toISOString()): Promise<File> {
  const previous = file.log.at(-1)?.hash ?? (await seed(file.transcript))
  const entry = { at, who, change }
  const next = { ...file, log: [...file.log, { ...entry, hash: await seal(previous, entry) }] }
  replay(next) // Un cambio que las reglas no permiten falla aquí y no llega al registro.
  return next
}

export async function start(transcript: Transcript, points: z.infer<typeof pointSchema>[], who: string): Promise<File> {
  let file: File = { transcript, log: [] }
  for (const [i, point] of points.entries()) file = await append(file, who, { action: 'propone', id: i + 1, point })
  return file
}

/** Número del primer registro cuya huella no coincide, o null si la cadena está completa. */
export async function firstBroken({ transcript, log }: File): Promise<number | null> {
  let previous = await seed(transcript)
  for (const [i, entry] of log.entries()) {
    if ((await seal(previous, entry)) !== entry.hash) return i + 1
    previous = entry.hash
  }
  return null
}

const TITLES = { decisión: 'Decisiones', compromiso: 'Compromisos', pendiente: 'Temas pendientes' } as const
export function toMarkdown(file: File): string {
  const items = replay(file)
  if (items.some((i) => i.status === 'por revisar')) throw new Error('Quedan puntos por revisar')
  const { title, date, people, lines } = file.transcript
  const out = [`# ${title}`, '', `Fecha: ${date}  `, `Asistentes: ${people.join(', ')}`]
  for (const [kind, name] of Object.entries(TITLES)) {
    const group = items.filter((i) => i.status === 'aprobado' && i.point.kind === kind)
    if (!group.length) continue
    out.push('', `## ${name}`, '')
    for (const { point } of group) {
      const line = lines[point.line - 1]!
      const extra = [point.owner, point.due].filter(Boolean).join(', ')
      out.push(`- ${point.text}${extra ? ` **${extra}.**` : ''}`, `  > [${line.time}] ${line.who}: «${point.quote}»`)
    }
  }
  return [...out, '', `Registro: ${file.log.length} cambios. Sello: \`${file.log.at(-1)!.hash}\``, ''].join('\n')
}
