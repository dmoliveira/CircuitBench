// node --import tsx tools/frames.mjs [previous-dist] [dist] > build/frames.json
// Compare production workers in Chromium, without rendering, network or disk
// access in the timed loop. A single directory measures repeatability alone.
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { chromium } from 'playwright'
import { transformWithOxc } from 'vite'
import { dialSource, ledcSource } from '../packages/board-c3/index.ts'
import { example } from '../packages/topology/examples.ts'

const image = (name) => readFileSync(`fixtures/firmware/${name}.hex`, 'utf8')
const prints = `void setup() {}
void loop() { Serial.println("é/Ω💡"); Serial.println(analogRead(0)); }`
// Name, circuit, program, initial run (ms), step (ms, zero for paused inputs), count.
const cases = [
  ['Uno button', example('button'), image('ButtonLamp'), 0, 1, 96],
  ['Uno PWM', example('pwm'), image('Dial'), 1300, 1, 96],
  ['Uno SPI', example('shift'), image('ShiftLab'), 980, 1, 96],
  ['Uno filter', example('filter'), image('Dial'), 32, 1, 96],
  ['Uno filter dense', example('filter'), image('Dial'), 32, 32, 12],
  ['C3 dial', example('pot', 'c3'), dialSource, 8300, 32, 96],
  ['C3 UTF-8', example('pot', 'c3'), prints, 640, 32, 96],
  ['C3 1 kHz', example('pwm', 'c3'), ledcSource(128), 1100, 32, 112],
  ['C3 2 kHz', example('pwm', 'c3'), ledcSource(513, 2000, 10), 550, 64, 96],
  ['C3 slow motion', example('pwm', 'c3'), ledcSource(128), 1100, 0.32, 96],
  ['C3 paused slider', example('pot', 'c3'), dialSource, 8300, 0, 96],
]

async function measure({ cases, worker }) {
  const { restoreFrame } = await import('/transport.js')
  const keys = ['trace', 'adc', 'serial', 'serialFormats', 'log']
  const count = (frame) => keys.reduce((n, key) => n + frame[key].length, 0)
  const encoder = new TextEncoder()
  const results = []
  for (const [name, c, firmware, prime, step, rounds] of cases) {
    const w = new Worker(worker, { type: 'module' })
    let previous
    let sent = 0
    let retained = 0
    let bytes = 0
    const times = []
    const hashes = []
    async function request(cmd, measured) {
      const start = performance.now()
      const packet = await new Promise((resolve, reject) => {
        w.onerror = (event) => reject(Error(event.message))
        w.onmessage = ({ data }) => resolve(data)
        w.postMessage(cmd)
      })
      // Earlier workers returned the full frame directly.
      const frame = packet.frame ? restoreFrame(packet, previous) : packet
      const elapsed = performance.now() - start
      if (!frame || frame.error) throw Error(`${name}: ${frame?.error ?? 'missing history'}`)
      previous = frame
      if (!measured) return
      times.push(elapsed)
      sent += count(packet.frame ?? packet)
      retained += count(frame)
      const json = encoder.encode(JSON.stringify(frame))
      bytes += json.length
      hashes.push(...new Uint8Array(await crypto.subtle.digest('SHA-256', json)))
    }
    w.postMessage({ type: 'load', runId: 1, c, firmware })
    for (let t = 0; t < prime; t += 160)
      await request({ type: 'step', cycles: 16000 * Math.min(160, prime - t) })
    for (let i = -8; i < rounds; i++) {
      const cmd = step
        ? { type: 'step', cycles: 16000 * step }
        : { type: 'set', id: 'RV1', value: (i + 101) % 101, changeId: i + 9 }
      await request(cmd, i >= 0)
    }
    w.terminate()
    times.sort((a, b) => a - b)
    const digest = await crypto.subtle.digest('SHA-256', Uint8Array.from(hashes))
    results.push({
      name,
      rounds,
      step,
      sent,
      retained,
      bytes,
      median: (times[Math.floor((rounds - 1) / 2)] + times[Math.floor(rounds / 2)]) / 2,
      p90: times[Math.ceil(rounds * 0.9) - 1],
      hash: [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join(''),
    })
  }
  return results
}

const reader = 'packages/runtime/transport.ts'
const { code } = await transformWithOxc(readFileSync(reader, 'utf8'), reader)
const dirs = process.argv.length > 2 ? process.argv.slice(2) : ['dist']
const origin = 'http://127.0.0.1'
const browser = await chromium.launch()
try {
  const page = await browser.newPage({ serviceWorkers: 'block' })
  const files = new Map([['/transport.js', code]])
  const builds = dirs.map((dir, i) => {
    const assets = `${dir}/assets`
    const file = readdirSync(assets).find((s) => /^worker-.*\.js$/.test(s))
    assert.ok(file, `Build ${dir} first`)
    const worker = `/${i}.js`
    files.set(worker, readFileSync(`${assets}/${file}`, 'utf8'))
    return { file, worker, runs: [] }
  })
  await page.route('**/*', (route) => {
    const path = new URL(route.request().url()).pathname
    const headers = {
      'Cross-Origin-Opener-Policy': 'same-origin',
      'Cross-Origin-Embedder-Policy': 'require-corp',
    }
    if (path === '/')
      return route.fulfill({
        headers,
        contentType: 'text/html',
        body: '<!doctype html><title>Worker comparison</title>',
      })
    if (!files.has(path)) return route.abort()
    return route.fulfill({ headers, contentType: 'text/javascript', body: files.get(path) })
  })
  await page.goto(origin)
  for (let i = 0; i < 3; i++) {
    // Alternate order to spread transient load across builds.
    for (const build of i % 2 ? builds.toReversed() : builds) {
      const results = await page.evaluate(measure, { cases, worker: build.worker })
      build.runs.push(results)
      for (const [j, row] of results.entries()) {
        const original = builds[0].runs[0][j]
        for (const key of ['hash', 'retained', 'bytes'])
          assert.equal(row[key], original[key], `${row.name} ${key} in ${build.file}`)
      }
    }
  }
  console.log(JSON.stringify({ chromium: browser.version(), builds }, null, 2))
} finally {
  await browser.close()
}
