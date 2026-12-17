// node --import tsx tools/startup.mjs [production URL] [--2d] > build/startup.json
// Count the requests made by the bench separately from background precaching.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { chromium } from 'playwright'
import { unzipSync } from 'fflate'
import { lessons } from '../packages/lessons/index.ts'
import { teachingStarters } from '../packages/board-c3/index.ts'

const flat = process.argv.includes('--2d')
const site = process.argv.slice(2).find((arg) => arg !== '--2d') ?? 'http://127.0.0.1:4197/'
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
  const bench = page.getByTestId('bench')
  if (flat || (await bench.getAttribute('data-graphics'))) {
    await page.locator(`[data-graphics="${flat ? '2d' : '3d'}"]`).waitFor()
  }
  // Include the initial instrument even if a slow download outlasts the step.
  await page
    .locator(
      '.trayBody > :is(.scope,.terminal,.meter,.diagnostics,.adcInstrument,.spiInstrument,.climateInstrument)',
    )
    .waitFor()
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
  const requests = (await Promise.all(files)).sort(([a], [b]) => a.localeCompare(b))
  assert.ok(requests.some(([name]) => name.startsWith('worker-')))
  if (flat) assert.ok(!requests.some(([name]) => /^(renderer|webgl)-/.test(name)))
  const total = (i) => requests.reduce((sum, f) => sum + f[i], 0)
  await page.close()
  return { lab, trace: sha(data), raw: total(1), gzip: total(2), requests }
}

try {
  if (flat) {
    // Copy just the saved preference to fresh contexts, not a warm HTTP cache.
    const page = await browser.newPage({ ...options, serviceWorkers: 'block' })
    await page.goto(site)
    await page.getByTitle('Lab settings').tap()
    await page.getByLabel(/Lightweight 2D/).check()
    options.storageState = await page.context().storageState()
    await page.close()
  }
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
    const board = lessons[lab - 1].board ?? 'uno'
    assert.equal(trace.board, board)
    await page.getByTitle('Projects and examples').tap()
    const archive = unzipSync(await save(page, button(page, 'Export .cbench')))
    const project = JSON.parse(new TextDecoder().decode(archive['project.json']))
    const lock = JSON.parse(new TextDecoder().decode(archive['part-lock.json']))
    assert.equal(project.lesson, lab - 1)
    assert.equal(project.key, lessons[lab - 1].key)
    assert.equal(project.circuit.board, board)
    assert.equal(lock.profile, board)
    assert.equal(lock.execution.engine, trace.engine)
    assert.equal(lock.execution.ticksPerSecond, trace.clockHz)
    assert.equal(lock.image, board === 'c3' ? trace.sourceSha256 : trace.hash)
    assert.equal(lock.source, sha(archive['Sketch.ino']))
    if (board === 'c3') {
      const source = teachingStarters[project.key]
      assert.ok(source)
      assert.equal(trace.engine, 'C3 teaching')
      assert.equal(trace.hash, 'interpreted')
      assert.equal(trace.target, 'esp32-c3-devkitm-1')
      assert.equal(trace.timeBase, 'ordered teaching events')
      assert.equal(lock.execution.target, trace.target)
      assert.equal(lock.execution.engineVersion, trace.engineVersion)
      assert.equal(lock.execution.timeBase, trace.timeBase)
      assert.equal(lock.execution.ledc, trace.ledc?.model)
      assert.equal(lock.execution.print, trace.serialMeta.model)
      assert.equal(lock.execution.spi, trace.spi?.model)
      assert.equal(trace.sourceSha256, sha(source))
      assert.equal(sha(archive['Sketch.ino']), sha(source))
      assert.equal(sha(archive['teaching.txt']), sha(source))
      assert.ok(!archive['application.hex'])
    } else {
      assert.equal(lock.execution.target, 'uno-r3.atmega328p')
      assert.equal(lock.execution.timeBase, 'instruction boundaries')
      assert.equal(trace.engine, `avr8js-${lock.execution.engineVersion}`)
      assert.equal(trace.hash, manifest[program].hex)
      assert.equal(sha(archive['Sketch.ino']), manifest[program].source)
      assert.equal(sha(archive['application.hex']), trace.hash)
    }
    offline.push({ lab, program, trace: sha(data), bytes: data.length })
  }
  for (const { lab, trace } of startup) assert.equal(offline[lab - 1].trace, trace)
  console.log(JSON.stringify({ startup, offline }, null, 2))
} finally {
  await browser.close()
}
