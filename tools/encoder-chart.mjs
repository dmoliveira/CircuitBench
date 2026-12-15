// Record one paused click from the shipped app. Cross-check the CSV markers
// and raw signals against the independent fixture before drawing the handout.
import assert from 'node:assert/strict'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { chromium } from 'playwright'

const ref = readFileSync('evidence/encoder.jsonl', 'utf8')
  .trim()
  .split('\n')
  .map((s) => JSON.parse(s))
  .find((r) => r.name === 'bounce')
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
try {
  const p = await browser.newPage({ viewport: { width: 1600, height: 1080 }, deviceScaleFactor: 2 })
  p.setDefaultTimeout(12000)
  await p.goto(new URL('?lab=27', process.argv[2] ?? 'http://127.0.0.1:4197/').href, {
    waitUntil: 'networkidle',
  })
  await p.getByTitle('Camera view').click()
  await p.getByRole('button', { name: 'Breadboard', exact: true }).click()
  await p.getByTitle('Step 1 ms').click()
  await p.getByLabel('Bounce').check()
  await p.getByRole('button', { name: 'ENC1 CW one click' }).click()
  await p.locator('.spiStamp', { hasText: '20/20' }).waitFor()
  assert.equal(await p.locator('.fallback').count(), 0)
  await p.mouse.move(5, 10)
  const box = await p.locator('.rotor').boundingBox()
  const shot = await p.screenshot({
    clip: {
      x: Math.round(box.x + box.width / 2) - 118,
      y: Math.round(box.y + box.height / 2) - 149,
      width: 520,
      height: 298,
    },
  })
  const load = async (title) => {
    const file = p.waitForEvent('download')
    await p.getByTitle(title).click()
    return readFileSync(await (await file).path(), 'utf8')
  }
  const trace = JSON.parse(await load('Export trace JSON'))
  const uart = trace.serial.map(({ cycle, byte }) => [cycle, byte])
  assert.deepEqual(uart, ref.uart)
  const levels = [[16000, 1, 1]]
  for (const { tPs, bits } of trace.signals) {
    const tick = Number(tPs) / 62500
    if (tick > 16000 && (bits.D2 !== levels.at(-1)[1] || bits.D3 !== levels.at(-1)[2]))
      levels.push([tick, bits.D2, bits.D3])
  }
  assert.deepEqual(levels, ref.levels)
  assert.equal(trace.signals.at(-1).values.LED1, ref.amps)
  assert.equal(Number(trace.endPs) / 62500, ref.end)
  for (const mode of ['raw', 'stable']) {
    if (mode === 'stable') await p.getByRole('button', { name: '1 ms stable 4' }).click()
    const data = await load('Export encoder CSV')
    const events = data
      .trim()
      .split('\n')
      .slice(1)
      .map((row) => {
        const cols = row.split(',')
        return [+cols[0], +cols[8], +cols[9]]
      })
    assert.deepEqual(events, ref.sigrok[mode])
    mkdirSync(`build/encoder-${mode}`, { recursive: true })
    writeFileSync(`build/encoder-${mode}/encoder.csv`, data)
  }
  const pic = await p.evaluate(
    async ({ ref, shot }) => {
      const image = new Image()
      image.src = `data:image/png;base64,${shot}`
      await image.decode()
      await document.fonts.ready
      const canvas = document.createElement('canvas')
      canvas.width = 2112
      canvas.height = 920
      const g = canvas.getContext('2d')
      g.scale(2, 2)
      const cream = '#fff5df',
        grey = '#becdce',
        mint = '#86e8c2',
        gold = '#ffbc58',
        blue = '#73c9ff'
      const box = (x, y, w, h, c, r = 10) => {
        g.fillStyle = c
        g.beginPath()
        g.roundRect(x, y, w, h, r)
        g.fill()
      }
      function label(s, x, y, c = cream, size = 18, mono = true, align = 'left') {
        g.fillStyle = c
        g.font = mono ? `500 ${size}px "IBM Plex Mono"` : `670 ${size}px "Inter Variable"`
        g.textAlign = align
        g.fillText(s, x, y)
      }
      box(0, 0, 1056, 460, '#1b292c', 0)
      label('LAB 27', 28, 45, gold, 19)
      label('One click, twenty transitions', 143, 47, cream, 30, false)
      label('UNO   /   QUADRATURE', 1026, 45, mint, 18, true, 'right')
      const {
        levels,
        end,
        sigrok: { raw, stable },
      } = ref
      box(28, 74, 416, 238, '#162022')
      g.save()
      g.clip()
      g.drawImage(image, 28, 74, 416, 238)
      g.restore()
      label('A  D2', 29, 348, gold, 19)
      label('COM  GND', 236, 348, grey, 19, true, 'center')
      label('B  D3', 443, 348, blue, 19, true, 'right')
      box(466, 74, 562, 286, '#101b1e')
      const x = (t) => 523 + ((t - 16000) * 480) / (end - 16000)
      const boundaries = [16000, ...stable.map(([tick]) => tick), end]
      for (const [i, tick] of boundaries.slice(0, -1).entries()) {
        const [, a, b] = levels.find(([t]) => t === tick)
        if (i) box(x(tick) - 0.6, 94, 1.2, 154, '#4e6a69', 0)
        label(`${a}${b}`, (x(tick) + x(boundaries[i + 1])) / 2, 116, mint, 21, true, 'center')
      }
      function wire(rows, ch, px, right, high, low, col) {
        g.strokeStyle = col
        g.lineWidth = 2.3
        g.lineJoin = 'round'
        g.beginPath()
        let y = high
        g.moveTo(px(rows[0][0]), y)
        for (const row of rows) {
          const pos = px(row[0])
          g.lineTo(pos, y)
          y = row[ch] ? high : low
          g.lineTo(pos, y)
        }
        g.lineTo(right, y)
        g.stroke()
      }
      label('A', 487, 160, gold, 20)
      label('B', 487, 223, blue, 20)
      wire(levels, 1, x, 1003, 135, 170, gold)
      wire(levels, 2, x, 1003, 198, 233, blue)
      label('First A closure', 487, 281, cream, 16, false)
      label('600 µs of bounce', 1003, 281, grey, 16, true, 'right')
      const t0 = raw[0][0]
      wire(
        [[t0 - 1600, 1, 1], ...levels.slice(1, 6)],
        1,
        (t) => 487 + ((t - t0 + 1600) * 516) / 12800,
        1003,
        301,
        335,
        gold,
      )
      box(28, 378, 1000, 1, '#405459', 0)
      label(`${raw.length} raw changes`, 29, 427, cream, 23, false)
      label('→', 255, 427, grey, 23)
      label(`${stable.length} stable steps`, 315, 427, mint, 23, false)
      label('→', 535, 427, grey, 23)
      label(`Serial: ${ref.text.trim().split('\n').at(-1)}`, 601, 427, cream, 21)
      label(`LED  ${(ref.amps * 1000).toFixed(3)} mA`, 1026, 427, gold, 21, true, 'right')
      return canvas.toDataURL('image/webp', 0.95).split(',')[1]
    },
    { ref, shot: shot.toString('base64') },
  )
  writeFileSync('docs/images/encoder.webp', Buffer.from(pic, 'base64'))
  console.log('Verified lab 27: 20 raw edges, 4 stable steps, 15 UART bytes, LED', ref.amps, 'A')
} finally {
  await browser.close()
}
