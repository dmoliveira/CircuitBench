import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'

export function offlineWorker(files: [string, Uint8Array][]) {
  const digests = Object.fromEntries(
    files.map(([name, bytes]) => [name, createHash('sha256').update(bytes).digest('base64')]),
  )
  const worker = readFileSync('apps/web/cache-worker.js', 'utf8')
  const body = `const digests = ${JSON.stringify(digests)}\n${worker}`
  const revision = createHash('sha256').update(body).digest('hex').slice(0, 16)
  return `const revision = '${revision}'\n${body}`
}
