// node --import tsx tools/startup.mjs [production URL] > build/startup.json
// Count the requests made by the bench separately from background precaching.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { chromium } from 'playwright'
import { unzipSync } from 'fflate'
import { lessons } from '../packages/lessons/index.ts'

const site = process.argv[2] ?? 'http://127.0.0.1:4197/'
const sha = (data) => createHash('sha256').update(data).digest('hex')
const manifest = JSON.parse(readFileSync('fixtures/firmware/manifest.json'))
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
const options = { viewport: { width: 390, height: 844 }, hasTouch: true }
const button = (page, name) => page.getByRole('button', { name, exact: true })
async function save(page, action) {
  const download = page.waitForEvent('download')
  await action.tap()
  return readFileSync(await (await download).path())
}

async function step(page, lab) {
  await page.goto(new URL(`?lab=${lab}`, site).href)
  await page.getByTitle('Step 1 ms').tap()
  await page.locator('.power', { hasText: 'Paused' }).waitFor()
  assert.equal(new URL(page.url()).searchParams.get('lab'), String(lab))
  return save(page, page.getByTitle('Export trace JSON'))
}

async function cold(lab) {
  const page = await browser.newPage({ ...options, serviceWorkers: 'block' })
  const files = []
  page.on('response', (response) => {
    const name = new URL(response.url()).pathname.split('/').pop()
    if (!/\.(js|ino|hex)$/.test(name)) return
    files.push(response.body().then((data) => [name, data.length, gzipSync(data).length]))
  })
  const data = await step(page, lab)
  const requests = await Promise.all(files)
  assert.ok(requests.some(([name]) => name.startsWith('worker-')))
  const total = (i) => requests.reduce((sum, f) => sum + f[i], 0)
  await page.close()
  return { lab, trace: sha(data), raw: total(1), gzip: total(2), requests }
}

try {
  const startup = [await cold(1), await cold(29)]
  const page = await browser.newPage(options)
  await page.goto(new URL('notebook/', site).href)
  await page.waitForFunction(() => !!navigator.serviceWorker.controller)
  await page.context().setOffline(true)
  const offline = []
  for (let lab = 1; lab <= lessons.length; lab++) {
    const data = await step(page, lab)
    const trace = JSON.parse(data)
    const program = (await page.locator('.footCode').innerText()).replace(/\.hex$/, '')
    assert.equal(trace.hash, manifest[program].hex)
    await page.getByTitle('Projects and examples').tap()
    const archive = unzipSync(await save(page, button(page, 'Export .cbench')))
    const project = JSON.parse(new TextDecoder().decode(archive['project.json']))
    assert.equal(project.lesson, lab - 1)
    assert.equal(project.key, lessons[lab - 1].key)
    assert.equal(sha(archive['Sketch.ino']), manifest[program].source)
    assert.equal(sha(archive['application.hex']), trace.hash)
    offline.push({ lab, program, trace: sha(data), bytes: data.length })
  }
  for (const { lab, trace } of startup) assert.equal(offline[lab - 1].trace, trace)
  console.log(JSON.stringify({ startup, offline }, null, 2))
} finally {
  await browser.close()
}
