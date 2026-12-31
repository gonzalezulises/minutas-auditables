import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { z } from 'zod'
import { parseTranscript, pointSchema } from '../src/contract.ts'
import { append, fileSchema, firstBroken, replay, start, toMarkdown } from '../src/log.ts'
import { issues } from '../src/verify.ts'

const transcript = parseTranscript(readFileSync('ejemplos/comite.txt', 'utf8'))
const points = z.array(pointSchema).parse(JSON.parse(readFileSync('ejemplos/propuesta.json', 'utf8')))
const begin = () => start(transcript, points, 'Propuesta')
const ana = 'Marta Salcedo'

test('la propuesta de ejemplo tiene tres puntos con observaciones', () => {
  assert.deepEqual(points.map((p) => issues(p, transcript)), [
    [], [], [], ['La cita no dice «40»'], [], ['Falta el responsable', 'Falta la fecha'], [], ['La cita no aparece en la transcripción'],
  ])
})

test('la fecha vale por día y mes, o por el próximo día de la semana', () => {
  const p = points[4]!
  assert.deepEqual(issues({ ...p, due: '2026-12-21' }, transcript), ['La cita no dice esa fecha'])
  assert.deepEqual(issues({ ...points[2]!, due: '2027-01-17' }, transcript), ['La cita no dice esa fecha'])
  // «1 de febrero» no respalda el 11 de febrero ni al revés.
  assert.deepEqual(issues({ ...points[0]!, due: '2027-02-11' }, transcript), ['La cita no dice esa fecha'])
})

test('una cita vacía o de otra línea no respalda nada', () => {
  for (const wrong of [{ quote: ' ' }, { line: 1 }, { line: 99 }, { line: 0 }])
    assert.ok(issues({ ...points[0]!, ...wrong }, transcript).includes('La cita no aparece en la transcripción'))
})

test('no se aprueba un punto con observaciones y el intento no queda en el registro', async () => {
  const file = await begin()
  await assert.rejects(append(file, ana, { action: 'aprueba', id: 4 }), /observaciones/)
  assert.equal(file.log.length, 8)
  const fixed = await append(file, ana, { action: 'corrige', id: 4, point: { ...points[3]!, text: 'Transferir un anticipo del 30 %.' } })
  assert.equal(replay(await append(fixed, ana, { action: 'aprueba', id: 4 }))[3]!.status, 'aprobado')
})

test('corregir un punto aprobado lo devuelve a revisión', async () => {
  let file = await append(await begin(), ana, { action: 'aprueba', id: 1 })
  await assert.rejects(append(file, ana, { action: 'aprueba', id: 1 }), /ya está aprobado/)
  file = await append(file, ana, { action: 'corrige', id: 1, point: { ...points[0]!, text: 'Abre el 1 de febrero.' } })
  assert.equal(replay(file)[0]!.status, 'por revisar')
})

test('la cadena señala el primer registro alterado, borrado o movido', async () => {
  const file = await append(await begin(), ana, { action: 'aprueba', id: 1 })
  assert.equal(await firstBroken(file), null)
  assert.equal(await firstBroken(fileSchema.parse(JSON.parse(JSON.stringify(file)))), null)
  const edit = structuredClone(file)
  const target = edit.log[1]!.change
  if (target.action === 'propone') target.point.text = 'El tope es de $84.000.'
  assert.equal(await firstBroken(edit), 2)
  assert.equal(await firstBroken({ ...file, log: file.log.toSpliced(4, 1) }), 5)
  assert.equal(await firstBroken({ ...file, log: [file.log[1]!, file.log[0]!, ...file.log.slice(2)] }), 1)
  const speech = structuredClone(file)
  speech.transcript.lines[4]!.text = 'El tope es de $84.000.'
  assert.equal(await firstBroken(speech), 1)
})

test('la minuta final exige revisar todo y deja fuera lo descartado', async () => {
  let file = await begin()
  assert.throws(() => toMarkdown(file), /por revisar/)
  for (const id of [1, 2, 3, 5, 7]) file = await append(file, ana, { action: 'aprueba', id })
  for (const id of [4, 6, 8]) file = await append(file, ana, { action: 'descarta', id, reason: 'Sin respaldo' })
  const text = toMarkdown(file)
  assert.match(text, /48\.000/)
  assert.doesNotMatch(text, /agencia|40 %/)
  assert.ok(text.includes(file.log.at(-1)!.hash))
})

test('una transcripción con una línea ilegible se rechaza', () => {
  assert.throws(() => parseTranscript('Título: X\nFecha: 2026-12-10\nAsistentes: A\n[00:01] A: hola\nsin formato'), /línea 5/)
})
