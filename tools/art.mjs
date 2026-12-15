// Generate the project art from live geometry, not a mock-up of the UI.
import { chromium } from 'playwright'
import { writeFileSync, mkdirSync } from 'node:fs'
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
try {
  const p = await browser.newPage({ viewport: { width: 1600, height: 980 }, deviceScaleFactor: 1.55 })
  await p.goto('http://127.0.0.1:5197/', { waitUntil: 'networkidle' })
  await p.locator('.run').click()
  await p.getByText('Running', { exact: true }).waitFor()
  await p.keyboard.down('Space')
  await p.locator('.readouts').getByText('2.899', { exact: false }).waitFor()
  await p.getByTitle('Camera view').click()
  await p.getByText('Oblique', { exact: true }).click()
  await p.evaluate(() => document.fonts.ready)
  mkdirSync('docs/images', { recursive: true })
  for (const [file, w, h] of [
    ['docs/images/hero.jpg', 1920, 610],
    ['public/social.jpg', 1200, 630],
  ]) {
    const data = await p.evaluate(
      async ([width, height]) => {
        const dest = document.createElement('canvas')
        dest.width = width
        dest.height = height
        const g = dest.getContext('2d')
        const s = width / 1920
        g.scale(s, s)
        const H = height / s,
          y = H / 2
        const back = g.createRadialGradient(1350, y, 20, 1250, y, 1370)
        back.addColorStop(0, '#395457')
        back.addColorStop(0.45, '#202e31')
        back.addColorStop(1, '#121a1d')
        g.fillStyle = back
        g.fillRect(0, 0, 1920, H)
        for (let i = 0; i < 1930; i += 30)
          for (let j = 0; j < H; j += 30) {
            g.fillStyle = '#91cabb29'
            g.fillRect(i, j, 2, 2)
            if (i % 150 === 0 && j % 150 === 0) {
              g.fillRect(i - 6, j, 14, 1.5)
              g.fillRect(i, j - 6, 1.5, 14)
            }
          }
        const board = document.querySelector('.bench canvas')
        const bw = 1180,
          bh = (bw * board.height) / board.width
        g.save()
        g.translate(1405, y + 5)
        g.rotate(-0.095)
        g.drawImage(board, -bw / 2, -bh / 2, bw, bh)
        g.restore()
        const logo = document.querySelector('.brand img')
        g.drawImage(logo, 92, y - 172, 69, 69)
        g.font = '500 23px "IBM Plex Mono"'
        g.fillStyle = '#f8b653'
        g.letterSpacing = '4px'
        g.fillText('VIRTUAL ELECTRONICS LAB', 188, y - 129)
        g.fillStyle = '#f8f4e6'
        g.font = '760 120px "Inter Variable"'
        g.letterSpacing = '-6px'
        g.fillText('CircuitBench', 82, y + 31)
        g.font = '500 34px "Inter Variable"'
        g.letterSpacing = '-.5px'
        g.fillStyle = '#d0dcda'
        g.fillText('Wire it. Run it. Follow the signal.', 91, y + 105)
        g.strokeStyle = '#7ae5c1'
        g.lineWidth = 5
        g.lineJoin = 'round'
        g.lineCap = 'round'
        g.beginPath()
        const trace = [
          [93, 175],
          [187, 175],
          [187, 146],
          [282, 146],
          [282, 175],
          [376, 175],
          [376, 146],
          [470, 146],
          [470, 175],
          [566, 175],
        ]
        trace.forEach(([x, v], i) => (i ? g.lineTo(x, y + v) : g.moveTo(x, y + v)))
        g.stroke()
        g.fillStyle = '#7ae5c1'
        g.beginPath()
        g.arc(566, y + 175, 7, 0, Math.PI * 2)
        g.fill()
        return dest.toDataURL('image/jpeg', 0.94).split(',')[1]
      },
      [w, h],
    )
    writeFileSync(file, Buffer.from(data, 'base64'))
  }
} finally {
  await browser.close()
}
