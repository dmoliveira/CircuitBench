// node --import tsx tools/greenhouse-chart.mjs [preview URL]
// Use the production worker and the same downloads a learner has. Compare
// each offline project replay with a fresh run at the requested deadlines.
import assert from 'node:assert/strict'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { chromium } from 'playwright'
import { capture, windowAt } from '../packages/instruments/index.ts'
import { greenhouse, scanCsv } from '../packages/instruments/greenhouse.ts'
import { greenhouseClass } from '../packages/lessons/classroom.ts'
import { Lab } from '../packages/runtime/index.ts'
import { lens } from '../packages/scene/digit.ts'

const url = process.argv[2] ?? 'http://127.0.0.1:4197/'
const hex = readFileSync('fixtures/firmware/Greenhouse.hex', 'utf8')
const hash = JSON.parse(readFileSync('fixtures/firmware/manifest.json', 'utf8')).Greenhouse.hex
const out = 'build/greenhouse-exports'
mkdirSync(out, { recursive: true })
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true })
  page.setDefaultTimeout(15000)
  await page.goto(new URL('?lab=29#notebook', url).href)
  await page.waitForFunction(() => !!navigator.serviceWorker.controller)
  await page.context().setOffline(true)
  await page.reload()
  const paused = () => page.locator('.power', { hasText: 'Paused' }).waitFor()
  async function download(button) {
    const file = page.waitForEvent('download')
    await button.tap()
    return readFileSync(await (await file).path())
  }
  const trace = () => download(page.getByTitle('Export trace JSON'))
  const csv = () => download(page.getByTitle('Export greenhouse CSV'))
  let bytes = 0,
    total = 0,
    example
  for (const [i, { name, build }] of greenhouseClass.experiments.entries()) {
    if (i) await page.getByTitle('Open greenhouse replays').tap()
    await page.getByRole('button', { name: `Replay ${name}`, exact: true }).tap()
    await paused()
    const raw = await trace(),
      data = await csv()
    const { circuit, events, end } = build()
    const lab = new Lab(circuit, hex)
    lab.events = events
    lab.advance(end)
    const frame = lab.frame(true)
    assert.ok(
      raw.equals(
        Buffer.from(
          capture(frame, 'uno', hash, {
            probes: ['A4', 'A5'].map((pin) => ({ pin, reference: 'GND' })),
            window: windowAt(frame.cycle, 20 * 160000),
            cursors: [],
          }),
        ),
      ),
      `${name} · trace mismatch`,
    )
    const result = greenhouse(frame)
    assert.equal(data.toString(), scanCsv(result))
    assert.equal(result.skipped, 0)
    assert.equal(frame.adc.length, 2 * result.scans.length)
    await page.getByTitle('Projects and examples').tap()
    const file = await download(page.getByRole('button', { name: 'Export .cbench', exact: true }))
    await page.locator('input[accept=".cbench"]').setInputFiles({
      name: `${name}.cbench`,
      mimeType: 'application/zip',
      buffer: file,
    })
    await page.locator('.power', { hasText: 'Power off' }).waitFor()
    await page.getByTitle('Projects and examples').tap()
    await page.getByRole('button', { name: /Replay from reset/ }).tap()
    await paused()
    assert.ok((await trace()).equals(raw), `${name} · replay trace mismatch`)
    assert.ok((await csv()).equals(data), `${name} · replay scan mismatch`)
    for (const [ext, content] of Object.entries({ json: raw, csv: data, cbench: file }))
      writeFileSync(`${out}/${name}.${ext}`, content)
    const scans = data
      .toString()
      .trim()
      .split('\n')
      .slice(1)
      .map((line) => line.split(',').map(Number))
    if (name === '06 Between reads') {
      const steps = []
      for (const { tPs, values } of JSON.parse(raw).signals) {
        assert.equal(values.A4, values.A5)
        if (steps.at(-1)?.[1] !== values.A4) steps.push([Number(tPs) / 62500, values.A4])
      }
      assert.equal(steps.length, 5)
      assert.equal(scans[3][6] - scans[3][2], 1792)
      assert.ok(scans[3][2] < steps[3][0] && steps[3][0] < scans[3][6])
      example = { steps, scans, lens }
    }
    bytes += raw.length + data.length
    total += scans.length
    console.log(name, scans.length, 'scans · offline archive matched')
  }
  console.log(total, 'scans,', bytes, 'trace and CSV bytes')
  assert.ok(example)
  const chart = await page.evaluate(async ({ steps, scans, lens }) => {
    await document.fonts.ready
    const canvas = document.createElement('canvas')
    canvas.width = 2200
    canvas.height = 1152
    const g = canvas.getContext('2d')
    g.scale(2, 2)
    const ink = '#102023',
      mint = '#92e8c6',
      white = '#faf1e1',
      grey = '#bbced1'
    const amber = '#ffc06d',
      blue = '#80ceff'
    function box(x, y, w, h, color, r = 0) {
      g.fillStyle = color
      g.beginPath()
      g.roundRect(x, y, w, h, r)
      g.fill()
    }
    function label(text, x, y, color, size = 17, align = 'left', mono = true) {
      g.font = mono ? `500 ${size}px "IBM Plex Mono"` : `670 ${size}px "Inter Variable"`
      g.textAlign = align
      g.fillStyle = color
      g.fillText(text, x, y)
    }
    function digit(mask, x, y) {
      box(x - 22, y - 28, 44, 56, '#28191c', 6)
      lens.forEach((polygon, i) => {
        g.fillStyle = mask & (1 << i) ? '#ff6950' : '#462b2b'
        g.beginPath()
        for (const [u, v] of polygon) g.lineTo(x + u * 3.5, y + v * 3.5)
        g.fill()
      })
    }
    // Both channels share this voltage in replay 06. Plot held levels,
    // including the two outages, using the applied switch ticks.
    function plot(from, to, top, step, precision) {
      const x = (t) => 162 + ((t / 16000 - from) * 854) / (to - from)
      const y = (v) => top + (5 - v) * 21
      for (let i = 0; i <= Math.round((to - from) / step); i++) {
        const ms = from + i * step
        const at = x(ms * 16000)
        box(at, top - 6, 1, 75, '#33494c')
        label(ms.toFixed(precision), at, top + 92, grey, 15, 'center')
      }
      label('Time / ms', 52, top + 92, grey, 15)
      for (const v of [5, 2.5]) label(v.toFixed(1) + ' V', 132, y(v) + 6, grey, 16, 'right')
      let level = steps.findLast(([t]) => t <= from * 16000)[1]
      g.beginPath()
      g.moveTo(162, y(level))
      for (const [t, v] of steps) {
        if (t <= from * 16000 || t >= to * 16000) continue
        g.lineTo(x(t), y(level))
        g.lineTo(x(t), y(v))
        level = v
      }
      g.lineTo(1016, y(level))
      g.lineWidth = 3
      g.strokeStyle = mint
      g.stroke()
      return { x, y }
    }
    box(0, 0, 1100, 576, '#1c2b2e')
    label('LAB 29', 28, 45, amber, 20)
    label('Two switches open. Only one sample changes.', 136, 46, white, 30, 'left', false)
    label('REPLAY 06', 1072, 44, mint, 17, 'right')
    box(28, 70, 1044, 223, ink, 12)
    label('DIS1', 132, 121, white, 18, 'right')
    const history = plot(10, 130, 178, 20, 0)
    for (const row of scans) {
      const at = history.x(row[0])
      digit(row[11], at, 115)
      box(at, 148, 1.5, 94, '#bacaca6b')
    }
    label('7 ms missed', history.x((steps[1][0] + steps[2][0]) / 2), 164, amber, 15, 'center')
    label('A4 and A5 rise together', 1072, 325, mint, 17, 'right')
    label('Zoom in on the second outage', 28, 326, white, 21, 'left', false)
    box(28, 343, 1044, 179, ink, 12)
    const detail = plot(80.08, 80.32, 404, 0.04, 2)
    const row = scans[3]
    const a = detail.x(row[2]),
      b = detail.x(row[6])
    const split = detail.x(steps[3][0])
    label(`Open at ${(steps[3][0] / 16000).toFixed(3)} ms`, split, 378, mint, 17, 'center')
    box(split - 0.75, 384, 1.5, 20, mint)
    for (const [at, pin, v, code, color] of [
      [a, 'A4', row[3], row[4], amber],
      [b, 'A5', row[7], row[8], blue],
    ]) {
      label(`${pin} → ${code}`, at, 378, color, 19, 'center')
      box(at - 1, 385, 2, 81, color)
      box(at - 7, detail.y(v) - 7, 14, 14, color, 7)
    }
    label(`Hold separation: ${(row[6] - row[2]) / 16} µs`, 28, 555, white, 18)
    label('The Uno samples light first, then heat.', 1072, 555, grey, 18, 'right', false)
    return canvas.toDataURL('image/webp', 0.95).split(',')[1]
  }, example)
  writeFileSync('docs/images/greenhouse.webp', Buffer.from(chart, 'base64'))
} finally {
  await browser.close()
}
