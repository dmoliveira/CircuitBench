import { chromium } from 'playwright'
const b = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
try {
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } })
  p.setDefaultTimeout(18000)
  p.on('pageerror', (e) => console.error(e.message))
  p.on('console', (m) => {
    if (m.type() === 'error' || m.type() === 'warning') console.log(m.text().slice(0, 180))
  })
  const site = process.argv[2] || 'http://127.0.0.1:4197/'
  await p.goto(new URL('?lab=1', site).href, { waitUntil: 'networkidle' })
  await p.locator('[data-graphics="3d"]').waitFor()
  const screen = async (name) => p.screenshot({ path: `build/${name}.png` })
  // Record an actual switch sequence. Space the edges in simulated time
  // so the scope shows the first return to ground even on a slow renderer.
  const until = (s) =>
    p.waitForFunction((s) => parseFloat(document.querySelector('.timer').textContent) >= s, s)
  await screen('review')
  await p.getByRole('button', { name: 'Run', exact: true }).click()
  await until(0.26)
  await p.keyboard.down('Space')
  await until(0.5)
  await p.keyboard.up('Space')
  await p.locator('.hold', { hasText: '0.000 mA' }).waitFor()
  await until(0.78)
  await p.keyboard.down('Space')
  await p.locator('.readouts').getByText('2.899', { exact: false }).waitFor()
  await until(1.02)
  await screen('live')
  console.log(await p.locator('footer').innerText())
  await p.keyboard.up('Space')
  await p.getByRole('button', { name: 'Pause', exact: true }).click()
  for (const [view, file] of [
    ['Low angle', 'low'],
    ['Oblique', 'oblique'],
  ]) {
    await p.getByTitle('Camera view').click()
    await p.getByText(view, { exact: true }).click()
    await screen(file)
  }
  await p.getByTitle('Home view').click()
  await p.setViewportSize({ width: 390, height: 844 })
  await screen('mobile')
  await p.getByTitle('Lab settings').click()
  await p.getByLabel(/Lightweight 2D/).check()
  await p.keyboard.press('Escape')
  await p.goto(new URL('?lab=1&build=1', site).href)
  await p.locator('[data-graphics="2d"]').waitFor()
  for (let i = 0; i < 2; i++) {
    await p.getByRole('button', { name: 'Place by name' }).click()
    await p.getByRole('button', { name: 'Place', exact: true }).click()
  }
  await p.locator('[data-target-pin="e22"]').waitFor()
  await screen('starter')
} finally {
  await b.close()
}
