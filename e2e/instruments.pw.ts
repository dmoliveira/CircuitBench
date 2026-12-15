import { expect, test, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'

async function download(page: Page, title: string) {
  const file = page.waitForEvent('download')
  await page.getByTitle(title).click()
  return readFileSync(await (await file).path(), 'utf8')
}

test('PWM readout marks complete cycles and high times on the same edges exported to JSON', async ({
  page,
}) => {
  await page.goto('./?lab=11')
  const run = page.locator('.run')
  const auto = page.locator('.measurements')
  const cursor = page.locator('.cursor')
  await run.click()
  await expect(auto).toContainText('50.2%')
  await run.click()
  await expect(page.locator('.power')).toHaveText('Paused')
  await expect(auto).toContainText(/490\.[123] Hz/)
  await page.getByTitle('Mark one period').click()
  await expect(cursor).toContainText('Δt 2.040 ms')
  await page.keyboard.press('Escape')
  await page.getByTitle('Mark high time').click()
  await expect(cursor).toContainText('Δt 1.024 ms')
  await expect(cursor).toContainText('ΔD9 -4.928 V')
  const trace = JSON.parse(await download(page, 'Export trace JSON'))
  const [a, b] = trace.scope.cursorPs
  const states = new Map(
    trace.signals.map((s: { tPs: string; bits: { D9: number } }) => [s.tPs, s.bits.D9]),
  )
  expect([states.get(a), states.get(b)]).toEqual([1, 0])
  expect(Math.abs((Number(b) - Number(a)) / 62500 - 16384)).toBeLessThan(6)
  await page.getByTitle('Clear cursors').click()
  await page.getByTitle('Expand instruments').click()
  await page.getByLabel('Channel 1 reference').selectOption('5V')
  await page.getByLabel('Measure channel').selectOption('0')
  await expect(auto).toContainText('-2.500 V')
  await page.getByLabel('Channel 1 reference').selectOption('A1')
  await expect(auto).toContainText('Floating')
})

test('a falling contact and a rising firmware output each stop once, and all eight logic lanes export', async ({
  page,
}) => {
  await page.goto('./?lab=17')
  await page.getByTitle('Logic analyser').click()
  await page.getByTitle('Expand instruments').click()
  await page.getByLabel('Channel 1', { exact: true }).selectOption('D8')
  await page.getByLabel('Channel 2', { exact: true }).selectOption('D2')
  await page.getByLabel('Channel 8', { exact: true }).selectOption('a15')
  await page.locator('.run').click()
  await expect(page.locator('.readouts')).toContainText('5.00')
  await page.getByTitle(/Trigger edge: rising/).click()
  await page.getByTitle(/Pause on the next falling/).click()
  await page.getByRole('switch', { name: 'DS1 switch 1 on bench' }).click()
  await expect(page.locator('.power')).toHaveText('Paused')
  await expect(page.locator('.caught')).toHaveText('D2 caught')
  await expect(page.locator('.readouts')).toContainText('0.000 mA')
  await page.getByLabel('Channel 2', { exact: true }).selectOption('D8')
  await page.getByLabel('Channel 1', { exact: true }).selectOption('D2')
  await page.getByTitle(/Trigger edge: falling/).click()
  await page.getByTitle(/Pause on the next rising/).click()
  await page.locator('.run').click()
  await expect(page.locator('.caught')).toHaveText('D8 caught')
  await expect(page.locator('.readouts')).toContainText('2.899')
  const vcd = await download(page, 'Export VCD')
  expect(vcd.match(/\$var wire/g)).toHaveLength(8)
  expect(vcd).toContain('a15 $end')
  expect(vcd).toMatch(/0!\n[\s\S]*#\d+\n1"/)
  await page.locator('.run').click()
  await expect(page.locator('.power')).toHaveText('Running')
  await expect(page.locator('.trigger')).toContainText('D8 trigger')
})

test('the GPIO driver lesson recovers the unrounded output resistance from two differential probes', async ({
  page,
}) => {
  await page.goto('./?lab=19')
  await page.locator('.run').click()
  await page.getByRole('switch', { name: 'DS1 switch 1 on bench' }).click()
  await expect(page.locator('.readouts')).toContainText('2.899')
  await page.locator('.run').click()
  await expect(page.locator('.power')).toHaveText('Paused')
  await page.locator('.scopeGrid').press('End')
  await expect(page.locator('.cursor')).toContainText('b15−b21 2.899 V')
  await expect(page.locator('.cursor')).toContainText('5V−D8 0.072 V')
  const trace = JSON.parse(await download(page, 'Export trace JSON'))
  const values = trace.signals.at(-1).values
  const [v1, v2] = trace.scope.probes.map(
    (p: { pin: string; reference: string }) => values[p.pin] - values[p.reference],
  )
  expect((1000 * v2) / v1).toBeCloseTo(25, 9)
  await page.getByLabel('Channel 1', { exact: true }).selectOption('b21')
  await page.getByLabel('Channel 1 reference').selectOption('b15')
  await expect(page.locator('.cursor')).toContainText('b21−b15 -2.899 V')
})

test.describe('touch oscilloscope', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })
  test('a 1 ms RC step has a readable endpoint and no invented future voltage', async ({ page }) => {
    await page.goto('./?lab=12')
    await page.getByTitle('Step 1 ms').tap()
    await expect(page.locator('.measurements')).toContainText('3.151 V')
    const grid = page.getByRole('group', { name: 'Trace cursors' })
    const { x, y, width, height } = (await grid.boundingBox())!
    const cursor = page.locator('.cursor')
    await page.touchscreen.tap(x + 0.2 * width, y + height / 2)
    await expect(cursor).toContainText('A 1.000 ms')
    await expect(cursor).toContainText('A0 3.151 V')
    await page.touchscreen.tap(x + 0.6 * width, y + height / 2)
    await expect(cursor).toContainText('ΔA0 —')
    await page.getByRole('button', { name: 'Log reading' }).tap()
    await page.getByTitle('Lab notebook').tap()
    await expect(page.getByLabel('Lab notes')).toHaveValue(
      /A \[1 ms\] A0 3\.151 V.*\nB \[3 ms\] Not recorded/,
    )
    await page.getByRole('button', { name: 'Back to lab' }).tap()
    await grid.press('Escape')
    await grid.press('Home')
    await grid.press('Enter')
    await grid.press('End')
    await expect(cursor).toContainText('Δt 1.000 ms')
    await expect(cursor).toContainText('ΔA0 3.151 V')
    await page.getByTitle('Clear cursors').tap()
    await page.getByTitle('Expand instruments').tap()
    await page.getByLabel('Channel 1 reference').selectOption('5V')
    await grid.press('End')
    await expect(cursor).toContainText('A0−5V -1.849 V')
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390)
  })
})
