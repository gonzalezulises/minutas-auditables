/** Uso: node src/cli.ts reunion.txt [minuta.json]. Propone la minuta con Claude y la guarda para revisarla en la página. */
import { readFile, writeFile } from 'node:fs/promises'
import { propose } from './claude.ts'
import { parseTranscript } from './contract.ts'
import { replay, start } from './log.ts'
import { issues } from './verify.ts'

const [input, output = 'minuta.json'] = process.argv.slice(2)
if (!input) {
  console.error('Uso: node src/cli.ts reunion.txt [minuta.json]')
  process.exit(2)
}
const transcript = parseTranscript(await readFile(input, 'utf8'))
const file = await start(transcript, await propose(transcript), 'Claude')
await writeFile(output, JSON.stringify(file, null, 2), { flag: 'wx' }) // No pisa una minuta ya revisada.
for (const { id, point } of replay(file)) console.log(`${id}. ${point.text}${issues(point, transcript).map((i) => `\n   ${i}`).join('')}`)
console.log(`\nGuardada en ${output}. Ábrela en la página para revisarla.`)
