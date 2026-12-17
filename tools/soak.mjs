// CB_URL=http://127.0.0.1:4197/ node tools/soak.mjs 1 [rounds=15] [seconds=60] [--2d]
// One offline Chromium tab. Each live minute is followed by a full replay at
// the same speed, a wiring fault, repair, reset and change of sketch.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { on } from 'node:events'
import { readFileSync } from 'node:fs'
import { chromium } from 'playwright'

const [speed, rounds = 15, seconds = 60] = process.argv
  .slice(2)
  .filter((s) => s !== '--2d')
  .map(Number)
assert.ok([0.01, 1, 2].includes(speed) && Number.isInteger(rounds) && rounds > 0)
assert.ok(seconds >= 4 && seconds <= 600)
const flat = process.argv.includes('--2d')
const site = process.env.CB_URL ?? 'http://127.0.0.1:4197/'
const sha = (data) => createHash('sha256').update(data).digest('hex')
const report = (data) => console.log(JSON.stringify(data))

// Keep the instrumentation out of the app. Capture delivery before React
// batches frames, and observe the first animation frame after the new
// pressed preset appears. This is a paint opportunity, not GPU completion.
function instrument(flat) {
  if (flat) localStorage.setItem('cb-graphics-1', '2d')
  const contexts = new Map()
  const gl = WebGL2RenderingContext.prototype
  for (const kind of ['Buffer', 'Texture', 'Framebuffer', 'Program', 'VertexArray']) {
    for (const action of ['create', 'delete']) {
      const name = action + kind
      const original = gl[name]
      gl[name] = function (...args) {
        const obj = original.apply(this, args)
        if (!this.stats) {
          this.stats = {}
          contexts.set(new WeakRef(this), this.stats)
        }
        if (action === 'create' ? obj : args[0])
          this.stats[kind] = (this.stats[kind] ?? 0) + (action === 'create' ? 1 : -1)
        return obj
      }
    }
  }
  window.gpu = () => {
    for (const key of contexts.keys()) if (!key.deref()) contexts.delete(key)
    return [...contexts.values()]
  }
  const post = Worker.prototype.postMessage
  const now = () => performance.now()
  const pending = new Map()
  let stats, click
  document.addEventListener('click', (e) => (click = e.timeStamp), true)
  function frames() {
    if (!stats || stats.end) return
    stats.frames++
    requestAnimationFrame(frames)
  }
  Worker.prototype.postMessage = function (cmd, ...args) {
    if (cmd.type === 'load' && !this.monitored) {
      this.monitored = true
      this.addEventListener('message', ({ data: { frame: f } }) => {
        if (!stats || f.runId !== stats.runId || stats.end) return
        if (f.error) throw Error(f.error)
        stats.messages++
        stats.log.push(...f.log)
        const row = pending.get(f.changeId)
        if (row) {
          pending.delete(f.changeId)
          row.reply = now() - row.sent
        }
        if (f.paused) {
          stats.end = now()
          stats.cycle = f.cycle
          if (stats.pause) stats.pauseMs = stats.end - stats.pause
        }
      })
    }
    if (cmd.type === 'load') window.runId = cmd.runId
    if (cmd.type === 'play' || cmd.type === 'replay') {
      stats = window.trial = {
        start: now(),
        runId: window.runId,
        frames: 0,
        messages: 0,
        inputs: [],
        log: [],
      }
      requestAnimationFrame(frames)
    } else if (cmd.type === 'pause' && stats && !stats.end) stats.pause = now()
    else if (cmd.type === 'set' && stats && !stats.end) {
      const row = { id: cmd.changeId, value: cmd.value, sent: now() }
      cmd = { ...cmd, sentAt: performance.timeOrigin + row.sent }
      pending.set(cmd.changeId, row)
      stats.inputs.push(row)
      const start = click
      const visible = () => {
        const selected = document.querySelector('.sampleGuide [aria-pressed=true]')
        if (Number(selected?.textContent) === row.value) row.visual = now() - start
        else if (now() - start < 5000) requestAnimationFrame(visible)
      }
      requestAnimationFrame(visible)
    }
    return post.call(this, cmd, ...args)
  }
}

// Garbage-collect both V8 isolates only between trials. Heap measures do
// not include total browser RSS, graphics memory or the offline cache.
async function inspector(page) {
  const cdp = await page.context().newCDPSession(page)
  const { targetInfos } = await cdp.send('Target.getTargets')
  const [target] = targetInfos.filter((t) => t.type === 'worker' && t.url === page.workers()[0].url())
  const { sessionId } = await cdp.send('Target.attachToTarget', { targetId: target.targetId })
  let id = 0
  async function worker(method) {
    const message = JSON.stringify({ id: ++id, method })
    const replies = on(cdp, 'Target.receivedMessageFromTarget', {
      signal: AbortSignal.timeout(15000),
    })
    await cdp.send('Target.sendMessageToTarget', { sessionId, message })
    for await (const [reply] of replies) {
      if (reply.sessionId !== sessionId) continue
      const data = JSON.parse(reply.message)
      if (data.id !== id) continue
      assert.ok(!data.error, data.error?.message)
      return data.result
    }
  }
  return async () => {
    assert.equal(page.workers().length, 1)
    await Promise.all([worker('HeapProfiler.collectGarbage'), cdp.send('HeapProfiler.collectGarbage')])
    const [main, runtime, dom, gl] = await Promise.all([
      cdp.send('Runtime.getHeapUsage'),
      worker('Runtime.getHeapUsage'),
      cdp.send('Memory.getDOMCounters'),
      page.evaluate(() => window.gpu()),
    ])
    return { main: main.usedSize, worker: runtime.usedSize, dom, gl }
  }
}

const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  page.setDefaultTimeout(18000)
  const errors = []
  const button = (name) => page.getByRole('button', { name, exact: true })
  const click = (name) => button(name).click()
  const title = (name) => page.getByTitle(name, { exact: true }).click()
  const power = (state, timeout) => page.locator('.power', { hasText: state }).waitFor({ timeout })
  const bench = () => page.locator(`[data-graphics="${flat ? '2d' : '3d'}"]`).waitFor()
  async function capture() {
    const file = page.waitForEvent('download')
    await title('Export trace JSON')
    const download = await file
    const data = readFileSync(await download.path())
    await download.delete()
    return data
  }
  page.on('pageerror', (e) => errors.push(e.message))
  let workers = 0
  page.on('worker', () => workers++)
  await page.addInitScript(instrument, flat)
  const connected = page.waitForEvent('worker')
  await page.goto(new URL('?lab=30', site).href)
  await bench()
  await page.waitForFunction(() => !!navigator.serviceWorker.controller)
  await page.context().setOffline(true)
  await page.getByLabel('Simulation speed').selectOption(String(speed))
  const runtime = await connected
  await runtime.evaluate(() => {
    self.queue = []
    self.addEventListener(
      'message',
      ({ data }) => {
        if (data.sentAt)
          self.queue.push([data.changeId, performance.timeOrigin + performance.now() - data.sentAt])
      },
      true,
    )
  })
  const memory = await inspector(page)
  const build = await page.locator('.buildTag').innerText()
  report({ build, chromium: browser.version(), speed, rounds, seconds, flat, initial: await memory() })
  const start = performance.now()
  const values = [75, 25, 76, 100, 0, 50]
  for (let round = 1; round <= rounds; round++) {
    const hz = round % 2 ? 1000 : 2000
    const source = `void setup() {
  ledcAttach(4, ${hz}, 8);
  ledcWrite(4, 128);
  pinMode(0, INPUT);
}
void loop() {
  Serial.println(analogRead(0));
  delay(10);
}`
    await click('Code')
    await page.getByLabel('Sketch source', { exact: true }).click()
    await page.keyboard.press('ControlOrMeta+a')
    await page.keyboard.insertText(source)
    await click('Apply teaching sketch')
    await click('Bench')
    await bench()
    await click('Run')
    await power('Running')
    const count = seconds >= 30 ? 24 : 6
    for (let i = 1; i <= count + 1; i++) {
      await page.waitForFunction(
        (at) => performance.now() - window.trial.start >= at,
        (i * seconds * 1000) / (count + 1),
        { timeout: seconds * 1000 + 18000 },
      )
      if (i <= count) await click(`Set ${values[(i - 1) % values.length]} %`)
    }
    await click('Pause')
    await power('Paused')
    const live = await page.evaluate(() => window.trial)
    const queue = new Map(await runtime.evaluate(() => self.queue.splice(0)))
    assert.equal(live.inputs.length, count)
    assert.deepEqual(
      live.log.map((x) => x.value),
      live.inputs.map((x) => x.value),
    )
    for (const row of live.inputs) {
      row.queue = Math.max(0, queue.get(row.id))
      assert.ok([row.visual, row.reply, row.queue].every(Number.isFinite))
    }
    const before = await capture()
    const trace = JSON.parse(before)
    const { signals, adc, adcMeta, serial, serialMeta } = trace
    assert.equal(trace.sourceSha256, sha(source))
    assert.equal(Number(trace.endPs) / 62500, live.cycle)
    assert.equal(trace.ledc.frequencyHz, hz)
    assert.ok(signals.length <= 2048 && adc.length <= 512 && serial.length <= 4096)
    assert.equal(trace.signalGap, Number(signals[0].tPs) > 0)
    assert.equal(trace.gap, !!(trace.signalGap || adcMeta.dropped || serialMeta.dropped))
    assert.ok(signals.every((s, i) => !i || +s.tPs >= +signals[i - 1].tPs))
    assert.ok(adc.every((s, i) => !i || s.cycle > adc[i - 1].cycle))
    assert.ok(serial.every((s, i) => !i || s.cycle >= serial[i - 1].cycle))
    const kept = [signals.length, adc.length, serial.length]
    const dropped = [trace.signalGap, adcMeta.dropped, serialMeta.dropped]
    const active = await memory()
    await title('Projects and examples')
    await page.getByRole('button', { name: /Replay from reset/ }).click()
    await power('Running')
    await power('Paused', seconds * 3000 + 18000)
    const replay = await page.evaluate(() => window.trial)
    assert.deepEqual(replay.log, live.log)
    assert.equal(replay.cycle, live.cycle)
    assert.equal(sha(await capture()), sha(before), `Trace mismatch in round ${round}`)
    await click('Schematic')
    await page.getByRole('button', { name: /W3 · IO0/ }).click()
    await click('Disconnect wire')
    await click('Lab guide')
    const sample = (hasText) => page.locator('.sampleReadout', { hasText }).waitFor()
    await page.locator('.dialStep').click()
    await sample('Floating at sample')
    await title('Undo')
    await page.locator('.dialStep').click()
    await sample('→ 2703')
    await title('Reset and power off')
    await power('Power off')
    const disposed = await memory()
    assert.equal(workers, 1)
    assert.deepEqual(errors, [])
    const timing = ({ cycle, frames, messages, start, end }) => ({
      ms: end - start,
      speed: cycle / 16000 / (end - start),
      fps: (frames * 1000) / (end - start),
      messages,
    })
    report({
      round,
      hz,
      workers,
      active,
      disposed,
      kept,
      dropped,
      bytes: before.length,
      hash: sha(before),
      live: timing(live),
      replay: timing(replay),
      pause: live.pauseMs,
      inputs: live.inputs,
    })
  }
  await page.close()
  report({ rounds, elapsed: performance.now() - start, errors, remaining: page.workers().length })
} finally {
  await browser.close()
}
