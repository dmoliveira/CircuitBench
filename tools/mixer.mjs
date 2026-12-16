// Capture one full Gray-code cycle offline. Each adjacent frame changes
// one switch. The lesson chart also includes a disconnected cathode.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'

const dies = ['RGB1', 'RGB1G', 'RGB1B']
const colours = ['#ffac9f', '#8de4b3', '#91caff']
const ma = (amps) => (amps * 1000).toFixed(3)
function chart(rows) {
  const lines = rows.map(({ bits, amps, total, open }, i) => {
    let offset = 0
    const bars = amps.map((a, j) => {
      const width = (a * 1000 * 30).toFixed(2)
      const x = 460 + offset
      offset += Number(width)
      return `    <text x="${206 + 106 * j}" fill="${colours[j]}">${ma(a)}</text>
    <rect x="${x.toFixed(2)}" y="-15" width="${width}" height="16" fill="${colours[j]}"/>`
    })
    return `  <g transform="translate(0 ${135 + i * 48})">
    <text x="28" text-anchor="start">${bits.join(' ')}</text>
    <rect x="460" y="-15" width="210" height="16" rx="3" fill="#34484b"/>
${bars.join('\n')}
    <text x="777" fill="#ffc378">${ma(total)}</text>
${open ? '    <text x="565" font-size="17" text-anchor="middle" fill="#fff7e7">W10 removed</text>\n' : ''}  </g>`
  })
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 812 620" width="812" height="620" role="img" aria-labelledby="title desc">
  <title id="title">Lab 17 · Current through the red, green and blue dies in milliamps</title>
  <desc id="desc">${rows.map(({ bits, amps, total, open }) => `Serial ${bits.join('')}${open ? ' with W10 removed' : ''}: ${amps.map(ma).join(', ')}; total ${ma(total)}.`).join(' ')}</desc>
  <rect width="812" height="620" rx="14" fill="#172629"/>
  <g font-family="sans-serif" font-weight="bold" font-size="25" fill="#fff7e7">
    <text x="28" y="43" fill="#ffc378">Lab 17</text>
    <text x="134" y="43">Where does the current go?</text>
    <text x="777" y="42" font-size="18" text-anchor="end" fill="#bcd1cf">Uno · 5 V · simulation</text>
  </g>
  <g font-family="sans-serif" font-size="19" fill="#c7dbd9" text-anchor="end">
    <text x="28" y="86" text-anchor="start">R G B</text>
    <text x="206" y="86">Red</text><text x="312" y="86">Green</text><text x="418" y="86">Blue</text>
    <text x="460" y="86" text-anchor="start">0</text><text x="670" y="86">7 mA</text>
    <text x="777" y="86">Total</text>
  </g>
  <rect x="16" y="100" width="780" height="383" rx="8" fill="#0f1b1d"/>
  <rect x="16" y="488" width="780" height="48" rx="8" fill="#392e23"/>
  <g font-family="monospace" font-size="23" text-anchor="end" fill="#f6f6ed">
${lines.join('\n')}
  </g>
  <g font-family="sans-serif" font-size="19" fill="#c7dbd9">
    <text x="28" y="569">R G B = last complete Serial line. Currents in mA, summed before rounding.</text>
    <text x="28" y="597" fill="#ffc378">Compare the last two rows. Which path do all three colours need?</text>
  </g>
</svg>
`
}

const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  page.setDefaultTimeout(20000)
  const url = new URL('?lab=17', process.argv[2] ?? 'http://127.0.0.1:4197/')
  const button = (name) => page.getByRole('button', { name, exact: true })
  await page.goto(new URL('notebook/', url).href)
  await page.waitForFunction(() => !!navigator.serviceWorker.controller)
  await page.context().setOffline(true)
  await page.goto(url.href)
  await page.locator('[data-graphics="3d"]').waitFor()
  await page.getByTitle('Camera view').click()
  await button('Breadboard').click()
  await page.getByTitle('Serial monitor').click()
  await page.evaluate(() => document.fonts.ready)
  const box = await page.locator('[data-board=breadboard]').boundingBox()
  const clip = { x: Math.round(box.x) - 19, y: Math.round(box.y) - 10, width: 684, height: 526 }
  await page.evaluate(({ x, y, width, height }) => {
    const caption = document.createElement('div')
    caption.id = 'caption'
    caption.style.cssText = `position:fixed;left:${x}px;top:${y + height - 84}px;width:${width}px;height:84px;display:grid;grid-template-columns:1fr auto 1fr;align-items:center;background:#182124;color:#e4e9e4;font:500 16px 'IBM Plex Mono';padding:8px 24px;z-index:100;pointer-events:none`
    document.body.append(caption)
  }, clip)
  const frames = []
  const rows = new Map()
  const names = ['DS1 switch 1', 'DS1 switch 2', 'S1 toggle']
  mkdirSync('build/mixer', { recursive: true })
  for (const key of [5, 1, 0, 4, 6, 2, 3, 7, 'open']) {
    const open = key === 'open'
    const state = open ? 7 : key
    const bits = names.map((_, i) => (state >> i) & 1)
    for (const [i, name] of names.entries()) {
      const switchFace = page.getByRole('switch', { name: `${name} on bench` })
      if ((await switchFace.isChecked()) !== Boolean(bits[i])) await switchFace.click()
    }
    const line = `R=${bits[0]} G=${bits[1]} B=${bits[2]}`
    if (open) {
      await button('Schematic').click()
      await page.getByRole('button', { name: /W10 · GND/ }).click()
      await button('Disconnect wire').click()
      await page.locator('.mixGuide', { hasText: 'e22' }).waitFor()
    } else {
      await button('Run').click()
      await page.waitForFunction(
        (s) =>
          document.querySelector('.terminal pre').textContent.trim().endsWith(s) &&
          parseInt(document.querySelector('.serialCount').textContent) % (s.length + 2) === 0,
        line,
      )
      await button('Pause').click()
      await page.locator('.power', { hasText: 'Paused' }).waitFor()
    }
    const download = page.waitForEvent('download')
    await page.getByTitle('Export trace JSON').click()
    const raw = readFileSync(await (await download).path())
    const trace = JSON.parse(raw)
    const serial = Buffer.from(trace.serial.map((s) => s.byte)).toString()
    assert.ok(serial.endsWith(line + '\r\n'))
    const { values, bits: logic } = trace.signals.at(-1)
    assert.equal(values.e22, open ? null : 0)
    if (open) {
      const intact = JSON.parse(readFileSync('build/mixer/rgb-7.json', 'utf8'))
      assert.equal(trace.endPs, intact.endPs)
      assert.deepEqual(trace.serial, intact.serial)
    }
    const amps = dies.map((id) => values[id])
    for (const [i, a] of amps.entries()) {
      assert.equal(logic[`D${2 + i}`], 1 - bits[i])
      assert.equal(logic[`D${8 + i}`], bits[i])
      assert.ok(Math.abs(a - values[`R${i + 1}`]) < 1e-12)
      const expected = open ? 0 : (bits[i] * (5 - [2, 2.9, 3.1][i])) / 1035
      assert.ok(Math.abs(a - expected) < 1e-12)
    }
    const total = amps.reduce((sum, a) => sum + a, 0)
    const currents = await page.locator('.mixChannels strong').allTextContents()
    assert.deepEqual(
      currents,
      amps.map((a) => `${ma(a)} mA`),
    )
    assert.equal(await page.locator('.mixSum strong').textContent(), `${ma(total)} mA`)
    rows.set(key, { bits, amps, total, open })
    writeFileSync(`build/mixer/rgb-${key}.json`, raw)
    console.log(line, open ? 'W10 removed' : 'intact', ...currents, '→', ma(total), 'mA')
    if (open) break
    await page.mouse.move(15, 90)
    await page.evaluate(
      ({ colours, currents }) => {
        const serial = document.querySelector('.terminal pre').textContent.trim().split('\n').at(-1)
        const channels = document.querySelector('.mixGuide .kv strong').textContent
        const current = document.querySelector('.mixSum strong').textContent
        const el = document.getElementById('caption')
        el.replaceChildren()
        for (const [s, colour, align] of [
          [serial, '#7ae5c1'],
          [channels, '#fff7ed', 'center'],
          ['Total ' + current, '#f8b653', 'right'],
          ['Red ' + currents[0], colours[0]],
          ['Green ' + currents[1], colours[1], 'center'],
          ['Blue ' + currents[2], colours[2], 'right'],
        ]) {
          const span = document.createElement('span')
          span.textContent = s
          span.style.color = colour
          span.style.textAlign = align ?? 'left'
          el.append(span)
        }
      },
      { colours, currents },
    )
    const file = `build/mixer/${state}.png`
    await page.screenshot({ path: file, clip })
    frames.push('-d', '1250', file)
  }
  execFileSync(
    'img2webp',
    ['-loop', '0', '-lossy', '-q', '88', '-m', '4', ...frames, '-o', 'docs/images/mixer.webp'],
    { timeout: 30000 },
  )
  writeFileSync('docs/images/mixer.svg', chart([0, 1, 2, 4, 3, 5, 6, 7, 'open'].map((k) => rows.get(k))))
} finally {
  await browser.close()
}
