// Lab 25: overlay the first nine clocks of two cold starts on one timebase.
import { chromium } from 'playwright'
import { readFileSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'

const runs = readFileSync('evidence/i2c.jsonl', 'utf8')
  .trim()
  .split('\n')
  .map((row) => JSON.parse(row))
const room = runs.find((r) => r.name === 'room')
const open = runs.find((r) => r.name === 'missing sensor')
for (const run of [room, open]) assert.deepEqual(run.sigrok, run.observed)
assert.deepEqual(room.sigrok.ticks.slice(0, 9), open.sigrok.ticks.slice(0, 9))
const browser = await chromium.launch()
try {
  const page = await browser.newPage()
  await page.goto(new URL('?lab=25', process.argv[2] ?? 'http://127.0.0.1:4197/').href, {
    waitUntil: 'networkidle',
    timeout: 12000,
  })
  const image = await page.evaluate(
    async ([room, open]) => {
      await document.fonts.ready
      const canvas = document.createElement('canvas')
      canvas.width = 2640
      canvas.height = 1152
      const g = canvas.getContext('2d')
      g.scale(2, 2)
      const cream = '#faf2df',
        grey = '#b6c9cb',
        gold = '#ffc05e',
        mint = '#8be6c1',
        blue = '#61caff',
        coral = '#ff9e83'
      function text(s, x, y, color = cream, size = 19, align = 'left', mono = true) {
        g.fillStyle = color
        g.textAlign = align
        g.font = mono ? `500 ${size}px "IBM Plex Mono"` : `650 ${size}px "Inter Variable"`
        g.fillText(s, x, y)
      }
      function line(col, width, ...points) {
        g.beginPath()
        for (const [x, y] of points) g.lineTo(x, y)
        g.strokeStyle = col
        g.lineWidth = width
        g.stroke()
      }
      function box(x, y, w, h, col, r = 8) {
        g.fillStyle = col
        g.beginPath()
        g.roundRect(x, y, w, h, r)
        g.fill()
      }
      box(0, 0, 1320, 576, '#1e292c', 0)
      text('LAB 25', 32, 52, gold, 21)
      text('Who answered on clock nine?', 146, 54, cream, 35, 'left', false)
      text('I²C  /  Uno → CB-T  /  0x48 write', 1284, 53, grey, 20, 'right')
      box(24, 84, 1272, 342, '#121c1f')
      const ticks = room.sigrok.ticks.slice(0, 9)
      const start = room.sigrok.packets[0][0]
      const fall = room.levels.find(([tick, clock]) => tick > ticks[8] && !clock)[0]
      const x = (t) => 190 + (735 * (t - start)) / (fall - start)
      const at = (r, t) => r.levels.findLast((row) => row[0] <= t)[2]
      box(x(ticks[8]) - 37, 91, 93, 328, '#313837')
      text('Clock', 44, 120, grey, 17)
      text('S', x(start), 120, mint, 20, 'center')
      line('#508577', 1.5, [x(start), 132], [x(start), 407])
      for (const [i, t] of ticks.entries()) {
        line(i === 8 ? cream : '#364d51', i === 8 ? 2 : 1, [x(t), 130], [x(t), 407])
        text(i + 1, x(t), 120, i === 8 ? cream : grey, 19, 'center')
        if (i < 8) text(at(room, t), x(t), 221, blue, 19, 'center')
      }
      for (const [row, [r, pin, col, name, detail]] of [
        [room, 1, gold, 'SCL', 'A5'],
        [room, 2, blue, 'SDA', 'U1 fitted'],
        [open, 2, blue, 'SDA', 'U1 removed'],
      ].entries()) {
        const y = (b) => 176 + row * 104 - b * 35
        text(name, 44, y(1) + 10, col, 22)
        text(detail, 44, y(0) + 3, grey, 16)
        let level = r.levels[0][pin]
        const path = [[157, y(level)]]
        for (const values of r.levels) {
          if (values[0] > fall) break
          if (level === values[pin]) continue
          path.push([x(values[0]), y(level)], [x(values[0]), y(values[pin])])
          level = values[pin]
        }
        path.push([948, y(level)])
        line(col, 3, ...path)
        if (!row) continue
        for (const [i, t] of ticks.entries()) {
          g.beginPath()
          g.arc(x(t), y(at(r, t)), i === 8 ? 7 : 4, 0, 2 * Math.PI)
          g.fillStyle = i === 8 ? (row === 1 ? mint : coral) : blue
          g.fill()
        }
      }
      text(`Tick ${ticks[8]}`, 990, 145, cream, 22)
      text(`${ticks[8] / 16} µs from reset`, 990, 176, grey, 19)
      for (const [i, r] of [room, open].entries()) {
        const ok = !i,
          top = 245 + i * 104
        const v = r.ninth.volts
        text(
          `${r.sigrok.packets[2][1]} · ${ok ? (1000 * v).toFixed(2) + ' mV' : v.toFixed(3) + ' V'}`,
          990,
          top,
          ok ? mint : coral,
          23,
        )
        text(ok ? 'Sensor pulls low' : 'R1 holds the line high', 990, top + 36, cream, 19, 'left', false)
      }
      const second = room.sigrok.packets.filter((p) => p[1] === 'DATA READ')[1][2]
      text('A different NACK', 37, 472, gold, 22, 'left', false)
      text(
        `S  48 W  ACK    00  ACK    Sr  48 R  ACK    ${second.toString(16)}  NACK    P`,
        1282,
        474,
        cream,
        23,
        'right',
      )
      line('#405355', 1, [36, 500], [1284, 500])
      text(
        `After reading ${second} °C the Uno releases SDA to end the read.`,
        38,
        546,
        cream,
        25,
        'left',
        false,
      )
      text('Last data byte  ·  normal NACK', 1282, 545, mint, 19, 'right')
      return canvas.toDataURL('image/webp', 0.96).split(',')[1]
    },
    [room, open],
  )
  writeFileSync('docs/images/i2c.webp', Buffer.from(image, 'base64'))
} finally {
  await browser.close()
}
