import { expect, test, type Page, type Route } from '@playwright/test'
import { readFileSync } from 'node:fs'

test.use({ serviceWorkers: 'block' })

const step = (p: Page) => p.getByTitle('Step 1 ms')
const run = (p: Page) => p.getByRole('button', { name: 'Run', exact: true })

test('Find a lab accepts a query before either project panel arrives on a phone', async ({
  page: p,
}) => {
  await p.setViewportSize({ width: 320, height: 568 })
  const starters = Promise.withResolvers<void>()
  const saves = Promise.withResolvers<void>()
  await p.route('**/Examples-*.js', async (r) => {
    await starters.promise
    await r.continue()
  })
  await p.route('**/LocalBenches-*.js', async (r) => {
    await saves.promise
    await r.continue()
  })
  await p.goto('./?lab=1')
  await step(p).click()
  await expect(p.locator('.saveState')).toHaveText('Saved locally')
  await p.getByTitle('Projects and examples').click()
  await p.getByRole('button', { name: 'Find a lab ↓' }).click()
  const query = p.getByLabel('Find a lab or starter')
  await expect(query).toBeFocused()
  await p.keyboard.type('C3')
  await expect(p.locator('.exampleGrid')).toHaveCount(0)
  starters.resolve()
  const boards = p.locator('.exampleGrid button')
  await expect(boards).toHaveCount(5)
  await expect(boards.first()).toHaveAccessibleName('16 Board migration ESP32-C3 · Teaching')
  await expect(boards.nth(1)).toHaveAccessibleName('30 C3 ADC saturation ESP32-C3 · Teaching')
  await expect(boards.nth(2)).toHaveAccessibleName('31 C3 LEDC dimmer ESP32-C3 · Teaching')
  await expect(boards.nth(3)).toHaveAccessibleName('32 C3 serial bytes ESP32-C3 · Teaching')
  await expect(boards.last()).toHaveAccessibleName('33 C3 SPI bit order ESP32-C3 · Teaching')
  await expect(p.locator('.openLocal')).toHaveCount(0)
  saves.resolve()
  await expect(p.locator('.openLocal')).toHaveCount(1)
  await expect(query).toHaveValue('C3')
  await expect(query).toBeInViewport({ ratio: 1 })
  await expect(query).toBeFocused()
})

async function hold(p: Page, lab: number) {
  const first = Promise.withResolvers<Route>()
  await p.addInitScript(() => localStorage.setItem('cb-graphics-1', '2d'))
  await p.route('**/worker-*.js', (r) => first.resolve(r), { times: 1 })
  await p.goto(`./?lab=${lab}`, { waitUntil: 'domcontentloaded' })
  return first.promise
}
async function trace(p: Page) {
  const saved = p.waitForEvent('download')
  await p.getByTitle('Export trace JSON').click()
  return readFileSync(await (await saved).path())
}

test('a delayed first step runs exactly once and reports the pending capture on a phone', async ({
  page: p,
}) => {
  await p.setViewportSize({ width: 320, height: 690 })
  const route = await hold(p, 11)
  await step(p).click()
  const power = p.locator('.power')
  await expect(power).toHaveText('Starting…')
  await expect(step(p)).toBeDisabled()
  await expect(p.locator('.run')).toBeDisabled()
  await expect(p.locator('.measurements')).toContainText('Waiting for the first frame')
  await expect(p.locator('.readouts')).toContainText('Starting…')
  await expect(p.getByTitle('Export trace JSON')).toBeDisabled()
  await expect(power).toBeInViewport({ ratio: 1 })
  await route.continue()
  await expect(power).toHaveText('Paused')
  await expect(p.locator('.measurements')).toContainText('Run longer')
  const cold = await trace(p)
  await p.getByTitle('Reset and power off').click()
  await expect(power).toHaveText('Power off')
  await step(p).click()
  await expect(power).toHaveText('Paused')
  expect(await trace(p)).toEqual(cold)
})

test('after a failed worker download Run and Step retry without losing a prior recording', async ({
  page: p,
}) => {
  await p.goto('./?lab=12')
  await step(p).click()
  await expect(p.locator('.power')).toHaveText('Paused')
  const before = await trace(p)
  await expect(p.locator('.saveState')).toHaveText('Saved locally')
  const held = Promise.withResolvers<Route>()
  await p.route('**/worker-*.js', (r) => held.resolve(r), { times: 1 })
  await p.reload({ waitUntil: 'domcontentloaded' })
  await run(p).click()
  await expect(p.locator('.power')).toHaveText('Starting…')
  await (await held.promise).abort('failed')
  await expect(p.locator('.toast')).toContainText('retry Run or Step')
  await expect(p.locator('.power')).toHaveText('Power off')
  await expect(run(p)).toBeEnabled()
  await p.getByTitle('Projects and examples').click()
  await expect(p.getByRole('button', { name: /Replay from reset.*0\.001 s/ })).toBeEnabled()
  await p.keyboard.press('Escape')
  const retry = p.waitForRequest('**/worker-*.js')
  await step(p).click()
  await retry
  await expect(p.locator('.power')).toHaveText('Paused')
  await expect(p.locator('.toast')).toHaveCount(0)
  expect(await trace(p)).toEqual(before)
})

test('power off cancels a queued boot and retry runs only the newly selected project', async ({
  page: p,
}) => {
  const held = await hold(p, 12)
  await run(p).click()
  await expect(p.locator('.power')).toHaveText('Starting…')
  await p.getByTitle('Reset and power off').click()
  await expect(p.locator('.power')).toHaveText('Power off')
  await p.getByTitle('Projects and examples').click()
  await p.getByRole('button', { name: '03 First light', exact: true }).click()
  await expect(p.locator('.footCode')).toHaveText('ButtonLamp.hex')
  const next = p.waitForRequest('**/worker-*.js')
  await run(p).click()
  await next
  await held.continue()
  await expect(p.locator('.power')).toHaveText('Running')
  await expect(p.locator('.readouts strong')).toHaveText(['5.00 V', '2.030 V', '2.970 mA'])
  await expect(p.locator('.toast')).toHaveCount(0)
})
