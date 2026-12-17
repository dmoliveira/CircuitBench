// Serve two real builds at the same Pages subpath. Set CB_PREVIOUS to a
// previous dist directory to measure an upgrade between different releases.
import { expect, test, type Page } from '@playwright/test'
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { extname, relative } from 'node:path'
import { gzipSync } from 'node:zlib'
import { offlineWorker } from '../tools/offline'

function files(dir: string) {
  const entries = readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((f) => f.isFile())
    .map((f) => relative(dir, `${f.parentPath}/${f.name}`).replaceAll('\\', '/'))
    .sort()
  return new Map(entries.map((name) => [name, readFileSync(`${dir}/${name}`)]))
}
const mime: Record<string, string> = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.woff2': 'font/woff2',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
}
const digest = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex')
const scope = '/CircuitBench/'

async function update(page: Page) {
  return page.evaluate(async () => {
    const registration = await navigator.serviceWorker.ready
    const finished = new Promise<string>((resolve) => {
      registration.onupdatefound = () => {
        const candidate = registration.installing!
        candidate.onstatechange = () => {
          if (candidate.state === 'activated' || candidate.state === 'redundant')
            resolve(candidate.state)
        }
      }
    })
    await registration.update()
    return finished
  })
}

test('an interrupted update keeps the lab usable and a retry reuses only verified files', async ({
  page,
  context,
}) => {
  const first = files(process.env.CB_PREVIOUS ?? 'dist')
  const latest = files('dist')
  // Same URL, new contents: even a stable file name must be checked.
  const second = new Map(latest)
  second.set('mark.svg', Buffer.concat([latest.get('mark.svg')!, Buffer.from('\n<!-- edition 2 -->')]))
  second.set('sw.js', Buffer.from(offlineWorker([...second].filter(([name]) => name !== 'sw.js'))))
  let release = first
  let interrupted = false
  const requested: string[] = []
  const server = createServer((req, res) => {
    const path = new URL(req.url!, 'http://localhost').pathname
    const name = path.slice(scope.length) || 'index.html'
    const bytes = release.get(name)
    if (!path.startsWith(scope) || !bytes) return res.writeHead(404).end()
    if (name !== 'sw.js') requested.push(name)
    res.writeHead(200, {
      'Content-Type': mime[extname(name)] ?? 'application/octet-stream',
      'Cache-Control': 'no-store',
    })
    // A 200 response containing stale content is a failed install as well.
    res.end(interrupted && name === 'mark.svg' ? first.get(name) : bytes)
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  try {
    const address = server.address()
    if (!address || typeof address === 'string') throw Error('No test port')
    const url = `http://127.0.0.1:${address.port}${scope}`
    await page.goto(url)
    await page.waitForFunction(() => !!navigator.serviceWorker.controller)
    const firstKeys = await page.evaluate(() => caches.keys())
    expect(firstKeys).toHaveLength(1)
    await page.evaluate(async (key) => {
      // Simulate an existing damaged download as well as a new release.
      const cache = await caches.open(key)
      await cache.put('CircuitBench.ipynb', new Response('incomplete'))
      await caches.open('another-application')
    }, firstKeys[0])
    release = second
    interrupted = true
    expect(await update(page)).toBe('redundant')
    expect(await page.evaluate(() => caches.keys())).toEqual([...firstKeys, 'another-application'])
    await context.setOffline(true)
    await page.reload()
    await page.getByTitle('Step 1 ms').click()
    await expect(page.locator('.power')).toHaveText('Paused')
    await context.setOffline(false)
    interrupted = false
    requested.length = 0
    expect(await update(page)).toBe('activated')
    const changed = [...second].flatMap(([name, data]) =>
      name !== 'sw.js' && (name === 'CircuitBench.ipynb' || !first.get(name)?.equals(data))
        ? [name]
        : [],
    )
    expect(requested.sort()).toEqual(changed.sort())
    if (process.env.CB_PREVIOUS) {
      const size = (names: string[]) =>
        names.reduce((n, name) => n + gzipSync(second.get(name)!).length, 0)
      const all = [...second.keys()].filter((key) => key !== 'sw.js')
      console.log(
        `Upgrade: ${changed.length}/${all.length} requests, ${size(changed)}/${size(all)} gzip bytes`,
      )
    }
    await context.setOffline(true)
    // A still-open tab must be able to fetch its original lazy editor.
    await page.getByRole('button', { name: 'Code', exact: true }).click()
    await expect(page.locator('.cm-content')).toBeVisible()
    await page.goto(url + '?lab=29')
    await expect(page.getByRole('button', { name: 'Timing', exact: true })).toBeVisible({
      timeout: 15000,
    })
    const hashes = await page.evaluate(
      async (names) => {
        return Promise.all(
          names.map(async (name) => {
            const bytes = await (await fetch(name)).arrayBuffer()
            const hash = await crypto.subtle.digest('SHA-256', bytes)
            return Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, '0')).join('')
          }),
        )
      },
      ['CircuitBench.ipynb', 'mark.svg'],
    )
    expect(hashes).toEqual([digest(second.get('CircuitBench.ipynb')!), digest(second.get('mark.svg')!)])
    await context.setOffline(false)
    release = latest
    requested.length = 0
    expect(await update(page)).toBe('activated')
    expect(requested).toEqual(['mark.svg'])
    const keys = await page.evaluate(() => caches.keys())
    expect(keys).toContain('another-application')
    expect(keys).toHaveLength(3)
    const active = keys.at(-1)!
    await page.evaluate(async (name) => {
      const cache = await caches.open(name)
      await cache.delete('docs/images/greenhouse.webp')
      await cache.put('CircuitBench.ipynb', new Response('incomplete'))
    }, active)
    await context.setOffline(true)
    requested.length = 0
    await page.getByTitle('Lab settings').click()
    const settings = page.getByRole('region', { name: 'Offline lab' })
    await settings.getByRole('button', { name: 'Check files' }).click()
    await expect(settings).toContainText(`2 of ${latest.size - 1} files missing`)
    expect(requested).toEqual([])
    await context.setOffline(false)
    await settings.getByRole('button', { name: 'Restore files' }).click()
    await expect(settings).toContainText(`Ready offline · ${latest.size - 1} files verified`)
    expect(requested.sort()).toEqual(['CircuitBench.ipynb', 'docs/images/greenhouse.webp'])
    await context.setOffline(true)
    await settings.getByRole('button', { name: 'Check files' }).click()
    await expect(settings.getByRole('button', { name: 'Check files' })).toBeEnabled()
    await expect(settings).toContainText('Ready offline')
  } finally {
    server.close()
    server.closeAllConnections()
  }
})
