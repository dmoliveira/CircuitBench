// Capture one full Gray-code cycle from the running lab. Each adjacent
// frame changes one switch. The captions use the UART and solved currents.
import { chromium } from 'playwright'
import { execFileSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'

const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  page.setDefaultTimeout(10000)
  const url = new URL('?lab=17', process.argv[2] ?? 'http://127.0.0.1:4197/')
  await page.goto(url.href, { waitUntil: 'networkidle' })
  await page.getByTitle('Camera view').click()
  await page.getByText('Breadboard', { exact: true }).click()
  await page.locator('.run').click()
  await page.getByRole('button', { name: 'Serial monitor' }).click()
  await page.evaluate(() => document.fonts.ready)
  const box = await page.locator('[data-board=breadboard]').boundingBox()
  const clip = { x: Math.round(box.x) - 19, y: Math.round(box.y) - 10, width: 684, height: 506 }
  await page.evaluate(({ x, y, width, height }) => {
    const caption = document.createElement('div')
    caption.id = 'caption'
    caption.style.cssText = `position:fixed;left:${x}px;top:${y + height - 64}px;width:${width}px;height:64px;display:flex;gap:20px;align-items:center;justify-content:space-between;background:#182124;color:#e4e9e4;font:500 16px 'IBM Plex Mono';padding:0 24px;z-index:100`
    document.body.append(caption)
  }, clip)
  const frames = []
  const names = ['DS1 switch 1', 'DS1 switch 2', 'S1 toggle']
  mkdirSync('build/mixer', { recursive: true })
  for (const state of [5, 4, 6, 7, 3, 2, 0, 1]) {
    const bits = names.map((_, i) => (state >> i) & 1)
    for (const [i, name] of names.entries()) {
      const switchFace = page.getByRole('switch', { name: `${name} on bench` })
      if ((await switchFace.isChecked()) !== Boolean(bits[i])) await switchFace.click()
    }
    const line = `R=${bits[0]} G=${bits[1]} B=${bits[2]}`
    await page.waitForFunction(
      (s) => document.querySelector('.terminal pre').textContent.trim().endsWith(s),
      line,
    )
    await page.mouse.move(15, 90)
    const caption = await page.evaluate(() => {
      const serial = document.querySelector('.terminal pre').textContent.trim().split('\n').at(-1)
      const channels = document.querySelector('.guide .kv strong').textContent
      const current = document.querySelector('.readouts button[title] strong').textContent
      const el = document.getElementById('caption')
      el.replaceChildren()
      for (const [s, colour] of [
        [serial, '#7ae5c1'],
        [channels, '#fff7ed'],
        [current, '#f8b653'],
      ]) {
        const span = document.createElement('span')
        span.textContent = s
        span.style.color = colour
        el.append(span)
      }
      return [serial, channels, current]
    })
    console.log(caption.join(' · '))
    const file = `build/mixer/${state}.png`
    await page.screenshot({ path: file, clip })
    frames.push('-d', '1250', file)
  }
  execFileSync(
    'img2webp',
    ['-loop', '0', '-lossy', '-q', '88', '-m', '4', ...frames, '-o', 'docs/images/mixer.webp'],
    { timeout: 30000 },
  )
} finally {
  await browser.close()
}
