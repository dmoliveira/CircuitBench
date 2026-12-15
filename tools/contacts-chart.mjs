// Plot the two switch lessons from production browser captures. Reject
// stale browser assets, changed firmware, or mismatched edge pairings.
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import { chromium } from 'playwright'

const { runs, firmware } = JSON.parse(readFileSync('evidence/contacts.json', 'utf8'))
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  page.setDefaultTimeout(15000)
  async function load(title) {
    const file = page.waitForEvent('download')
    await page.getByTitle(title).click()
    return readFileSync(await (await file).path(), 'utf8')
  }
  const captures = []
  for (const [i, ref] of runs.entries()) {
    if (i % 5 === 0)
      await page.goto(
        new URL(`?lab=${i === 0 ? 8 : 9}#notebook`, process.argv[2] ?? 'http://127.0.0.1:4197/').href,
      )
    else await page.getByTitle('Open the five contact replays').click()
    await page.getByRole('button', { name: `Replay ${ref.name}`, exact: true }).click()
    await page.locator('.power', { hasText: 'Paused' }).waitFor()
    const trace = JSON.parse(await load('Export trace JSON'))
    assert.equal(trace.hash, firmware[ref.program].hex)
    assert.ok(!trace.gap)
    const events = { D2: [], D8: [], uart: trace.serial.map(({ cycle, byte }) => [cycle, byte]) }
    for (const { tPs, bits } of trace.signals)
      for (const pin of ['D2', 'D8']) {
        const value = bits[pin]
        if (typeof value === 'number' && events[pin].at(-1)?.[1] !== value)
          events[pin].push([Number(tPs) / 62500, value])
      }
    assert.deepEqual(events, ref.avr8js)
    const csv = (await load('Export debounce CSV'))
      .trim()
      .split('\n')
      .slice(1)
      .map((row) => row.split(','))
    assert.deepEqual(
      csv.map((r) => [+r[0], +r[1]]),
      events.D2.slice(1),
    )
    assert.deepEqual(
      csv.flatMap((r, i) => (r[9] ? [[i + 1, +r[10]]] : [])),
      ref.delays.avr8js,
    )
    const ideal = [[0, 0], ...csv.filter((r) => r[6]).map((r) => [+r[6], 1 - Number(r[1])])]
    assert.equal(ideal.length - 1, ref.ideal20)
    captures.push({ ...events, ideal })
    console.log(ref.program, ref.name, 'matched', csv.length, 'input intervals')
  }
  const plates = await page.evaluate(
    async ({ raw, filtered, phase, observations }) => {
      await document.fonts.ready
      const canvas = document.createElement('canvas')
      canvas.width = 2200
      canvas.height = 1152
      const g = canvas.getContext('2d')
      g.scale(2, 2)
      const amber = '#ffc270',
        blue = '#82ccff',
        mint = '#93efc8',
        white = '#fff5e3',
        muted = '#b9cccc',
        line = '#3b5052',
        ink = '#102023'
      function box(x, y, w, h, c, r = 0) {
        g.fillStyle = c
        g.beginPath()
        g.roundRect(x, y, w, h, r)
        g.fill()
      }
      function label(s, x, y, c = white, px = 18, align = 'left', mono = true) {
        g.fillStyle = c
        g.font = mono ? `500 ${px}px "IBM Plex Mono"` : `670 ${px}px "Inter Variable"`
        g.textAlign = align
        const width = g.measureText(s).width
        if (x + (align === 'left' ? width : align === 'center' ? width / 2 : 0) > 1100)
          throw Error('Label overrun: ' + s)
        g.fillText(s, x, y)
      }
      function header(n, title, lesson) {
        box(0, 0, 1100, 576, '#1c2b2e')
        label(`LAB ${n}`, 28, 45, amber, 20)
        label(title, 136, 46, white, 31, 'left', false)
        label(lesson, 1072, 44, mint, 17, 'right')
      }
      // Use unrounded event ticks; only the axis labels are in milliseconds.
      function plot(from, to, step, y, height) {
        const x = (ms) => 180 + ((ms - from) * 850) / (to - from)
        box(28, y, 1044, height, ink, 12)
        for (let ms = from; ms <= to; ms += step) {
          box(x(ms), y + 17, 1, height - 55, line)
          label(String(ms), x(ms), y + height - 13, muted, 16, 'center')
        }
        label('Time / ms', 48, y + height - 13, muted, 16)
        return (name, rows, top, colour) => {
          label(name, 48, top + 22, colour, 18)
          const left = rows.findLast(([t]) => t <= from * 16000)
          let value = left[1]
          const level = () => top + (value ? 0 : 27)
          g.beginPath()
          g.moveTo(x(from), level())
          for (const [tick, next] of rows) {
            if (tick <= from * 16000 || tick >= to * 16000) continue
            g.lineTo(x(tick / 16000), level())
            value = next
            g.lineTo(x(tick / 16000), level())
          }
          g.lineTo(x(to), level())
          g.strokeStyle = colour
          g.lineWidth = 2.7
          g.stroke()
        }
      }
      const image = () => canvas.toDataURL('image/webp', 0.95).split(',')[1]
      header('08', 'One press, seven edges', 'UNO   /   CONTACT BOUNCE')
      label('The first 8 ms around contact', 28, 89, white, 20, 'left', false)
      label('D2 goes low four times', 1072, 89, amber, 18, 'right')
      const close = plot(44, 52, 1, 103, 162)
      close('D2 input', raw.D2, 126, amber)
      close('D8 raw', raw.D8, 183, blue)
      label('The full press and release', 28, 305, white, 20, 'left', false)
      label('D8 changes: 14 raw  /  2 debounced', 1072, 305, mint, 18, 'right')
      const full = plot(40, 140, 10, 319, 192)
      full('D2 input', raw.D2, 338, amber)
      full('D8 raw', raw.D8, 386, blue)
      full('D8 filtered', filtered.D8, 434, mint)
      label('02 Bounce   /   ButtonLamp and Debounce run the same switch schedule.', 28, 553, muted, 18)
      const first = image()
      header('09', 'Two equal presses, one response', 'UNO   /   DEBOUNCE')
      label('19.5 ms at 29 ms', 28, 91, amber, 19)
      label('19.5 ms at 90 ms', 1072, 91, amber, 19, 'right')
      const timing = plot(20, 120, 10, 107, 232)
      timing('D2 input', phase.D2, 136, amber)
      timing('D8 sketch', phase.D8, 200, blue)
      timing('Ideal 20 ms', phase.ideal, 264, mint)
      const edges = observations.filter((o) => o.write === 'changed')
      for (const i of [0, 1]) {
        const x = 28 + i * 532
        const a = edges[2 * i].changed,
          b = edges[2 * i + 1].changed
        box(x, 361, 512, 137, ink, 10)
        label(i ? 'Second press' : 'First press', x + 21, 393, white, 21, 'left', false)
        label(`millis()   ${a} → ${b}`, x + 21, 435, amber, 21)
        label(`Δ ${b - a}`, x + 487, 435, white, 21, 'right')
        label(i ? 'D8 stays low' : 'D8 rises after 19.237 ms', x + 21, 474, blue, 20)
      }
      label(
        '05 Phase test   /   The sketch compares clock counts. The ideal filter measures elapsed time.',
        28,
        547,
        muted,
        17,
      )
      return [first, image()]
    },
    {
      raw: captures[1],
      filtered: captures[6],
      phase: captures[9],
      observations: runs[9].memory.observations,
    },
  )
  for (const [i, name] of ['bounce', 'debounce'].entries())
    writeFileSync(`docs/images/${name}.webp`, Buffer.from(plates[i], 'base64'))
} finally {
  await browser.close()
}
