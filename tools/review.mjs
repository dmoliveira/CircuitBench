import { chromium } from 'playwright'
const b = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
try {
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } })
  p.setDefaultTimeout(7000)
  p.on('pageerror', (e) => console.error(e.message))
  p.on('console', (m) => {
    if (m.type() === 'error' || m.type() === 'warning') console.log(m.text().slice(0, 180))
  })
  await p.goto(process.argv[2] || 'http://127.0.0.1:5197/', { waitUntil: 'networkidle' })
  const screen = async (name) => p.screenshot({ path: `build/${name}.png` })
  await screen('review')
  await p.getByRole('button', { name: 'Run', exact: true }).click()
  await p.getByText('Running', { exact: true }).waitFor()
  await p.keyboard.down('Space')
  await p.locator('.readouts').getByText('2.899', { exact: false }).waitFor()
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
} finally {
  await b.close()
}
