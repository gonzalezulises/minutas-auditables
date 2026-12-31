import { z } from 'zod'

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)

export const transcriptSchema = z.object({
  title: z.string().min(1),
  date: day,
  people: z.array(z.string().min(1)).min(1),
  lines: z.array(z.object({ time: z.string(), who: z.string(), text: z.string() })).min(1),
})
export type Transcript = z.infer<typeof transcriptSchema>

/** `line` cuenta desde 1, como se lee en la transcripción. */
export const pointSchema = z.object({
  kind: z.enum(['decisión', 'compromiso', 'pendiente']),
  text: z.string().trim().min(1),
  owner: z.string().nullable(),
  due: day.nullable(),
  line: z.number().int(),
  quote: z.string(),
})
export type Point = z.infer<typeof pointSchema>

/** Lee el formato de `ejemplos/comite.txt`. Una línea que no se entiende detiene la lectura: no se pierde texto en silencio. */
export function parseTranscript(source: string): Transcript {
  const head = (key: string) => source.match(new RegExp(`^${key}:\\s*(.+)$`, 'm'))?.[1]?.trim()
  const lines = source
    .split(/\r?\n/)
    .map((text, i) => ({ text: text.trim(), n: i + 1 }))
    .filter(({ text }) => text && !/^(Título|Fecha|Asistentes):/.test(text))
    .map(({ text, n }) => {
      const match = text.match(/^\[([\d:]+)\]\s*([^:]+):\s*(.+)$/)
      if (!match) throw new Error(`La línea ${n} no tiene la forma «[mm:ss] Nombre: texto»`)
      return { time: match[1]!, who: match[2]!.trim(), text: match[3]! }
    })
  return transcriptSchema.parse({
    title: head('Título'),
    date: head('Fecha'),
    people: head('Asistentes')?.split(',').map((p) => p.trim()),
    lines,
  })
}
