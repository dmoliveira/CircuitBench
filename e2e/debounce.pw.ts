import { expect, test, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'

const btn = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const counts = (p: Page) => p.locator('.contactInstrument .spiWires b')
const change = (p: Page) => p.getByLabel('D2 change', { exact: true })
async function download(p: Page, title: string) {
  const file = p.waitForEvent('download')
  await p.getByTitle(title).click()
  return readFileSync(await (await file).path(), 'utf8')
}
async function run(p: Page, name: string) {
  await btn(p, 'Replay ' + name).click()
  await expect(p.locator('.power')).toHaveText('Paused')
}

test('raw button chatter and the ideal hold sweep use the same immutable capture', async ({ page }) => {
  await page.goto('./?lab=8#notebook')
  await run(page, '02 Bounce')
  await expect(counts(page)).toHaveText(['14', '14', '2'])
  const before = await download(page, 'Export trace JSON')
  for (const [ms, n] of [
    ['0', '14'],
    ['0.5', '10'],
    ['1', '6'],
    ['2', '2'],
  ]) {
    await page.getByLabel('Ideal hold time').selectOption(ms)
    await expect(counts(page)).toHaveText(['14', '14', n])
  }
  expect(await download(page, 'Export trace JSON')).toEqual(before)
  await change(page).selectOption({ index: 6 })
  await btn(page, '10 ms').click()
  await expect(page.locator('.contactInstrument time')).toHaveText('10 ms view · ')
  await expect(page.locator('.contactRow').nth(1)).toContainText('8.3125 µs')
  await btn(page, 'Logic').click()
  await expect(page.locator('.cursor strong')).toHaveAttribute(
    'title',
    'A: 821761 ticks · B: 821894 ticks',
  )
  await btn(page, 'Debounce').click()
  await expect(change(page)).toHaveValue('821761')
  await btn(page, 'Fit').click()
  await btn(page, 'Replays').click()
  await run(page, '04 Double')
  await expect(counts(page)).toHaveText(['28', '28', '4'])
})

test('a replay on the learner’s bench uses the imported application and keeps an edited return and undo history', async ({
  page,
}) => {
  await page.goto('./?lab=8')
  await btn(page, 'Schematic').click()
  await page.getByRole('button', { name: /W2 · GND/ }).click()
  await btn(page, 'Disconnect wire').click()
  await btn(page, 'Code').click()
  await page.locator('input[accept=".hex"]').setInputFiles('fixtures/firmware/Debounce.hex')
  await expect(page.locator('.codeActions')).toContainText('Imported Debounce.hex')
  await btn(page, 'Replays').click()
  await page.getByLabel('Use my circuit and HEX').check()
  await run(page, '02 Bounce')
  await expect(counts(page)).toHaveText(['14', '2', '2'])
  const trace = JSON.parse(await download(page, 'Export trace JSON'))
  const high = trace.signals.find((s: { bits: { D8: number } }) => s.bits.D8 === 1)
  expect(high.values.LED1).toBe(0)
  expect(high.values.d14).toBeNull()
  await change(page).selectOption('821761')
  await expect(page.locator('.contactRow').nth(1)).toContainText('20.4259 ms')
  await page.getByTitle('Undo', { exact: true }).click()
  await expect(counts(page)).toHaveText(['0', '0', '0'])
  await expect(page.locator('.contactInstrument')).toContainText('Since wiring edit')
  await btn(page, 'Replays').click()
  await page.getByLabel('Use my circuit and HEX').check()
  await run(page, '02 Bounce')
  const repaired = JSON.parse(await download(page, 'Export trace JSON'))
  expect(repaired.hash).toEqual(trace.hash)
  expect(repaired.signals.some((s: { values: { LED1: number } }) => s.values.LED1 > 0.0028)).toBe(true)
  await expect(page.getByTitle('Redo', { exact: true })).toBeEnabled()
})

test.describe('offline switch experiment', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })
  test('two equal pulses give different measured decisions while the ideal filter accepts both or neither', async ({
    page,
    context,
  }) => {
    await page.goto('./?lab=9#notebook')
    await page.waitForFunction(() => !!navigator.serviceWorker.controller)
    await context.setOffline(true)
    await btn(page, 'Replay 05 Phase test').tap()
    await expect(page.locator('.power')).toHaveText('Paused')
    await expect(counts(page)).toHaveText(['4', '2', '0'])
    await change(page).selectOption({ index: 0 })
    const rows = page.locator('.contactRow')
    await expect(rows.first()).toContainText('19.5 ms')
    await expect(rows.nth(1)).toContainText('19.237 ms')
    await expect(rows.last()).toContainText('Too short')
    await btn(page, 'Log reading').tap()
    const csv = await download(page, 'Export debounce CSV')
    expect(csv.trim().split('\n')).toHaveLength(5)
    expect(csv).toContain('464000,0,776000,next,320000,short,,1,paired,771792,307792,0,0,0')
    await btn(page, 'Logic').tap()
    await expect(page.locator('.cursor strong')).toHaveAttribute(
      'title',
      'A: 464000 ticks · B: 771792 ticks',
    )
    await btn(page, 'Debounce').tap()
    await btn(page, 'Next D2 edge').tap()
    await btn(page, 'Next D2 edge').tap()
    await expect(rows.first()).toContainText('19.5 ms')
    await expect(rows.nth(1)).toContainText('No edge')
    await expect(btn(page, 'Logic')).toBeDisabled()
    await page.getByLabel('Ideal hold time').selectOption('19.5')
    await expect(counts(page)).toHaveText(['4', '2', '4'])
    await expect(rows.last()).toContainText('Switch high')
    await page.setViewportSize({ width: 568, height: 320 })
    await expect(rows.last()).toBeInViewport({ ratio: 1 })
    await page.setViewportSize({ width: 390, height: 844 })
    await btn(page, 'Replays').tap()
    await expect(page.getByLabel('Lab notes')).toHaveValue(
      /D2 4 · D8 2 · Ideal 0 at 20 ms.*tick 464000.*tick 771792/s,
    )
    await run(page, '03 Short tap')
    await expect(counts(page)).toHaveText(['14', '0', '0'])
  })
})
