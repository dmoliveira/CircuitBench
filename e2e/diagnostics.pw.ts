import { expect, test, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'

const btn = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
async function inspect(page: Page, name: string) {
  await btn(page, 'Replay ' + name).click()
  await expect(page.locator('.power')).toHaveText('Paused')
  await expect(page.getByRole('group', { name: 'Choose a diagnosis' })).toBeVisible()
  await expect(page.locator('.fault')).toHaveCount(0)
  const download = page.waitForEvent('download')
  await page.getByTitle('Export trace JSON').click()
  return JSON.parse(readFileSync(await (await download).path(), 'utf8'))
}

test('four identical button presses and UART streams give different diagnoses and meter readings', async ({
  page,
}) => {
  await page.goto('./?lab=4#notebook')
  const notes = page.getByLabel('Lab notes')
  await notes.fill('My prediction')
  const reference = await inspect(page, '01 Reference')
  await expect(page.locator('.diagFacts')).toContainText('LED1 2.899 mA')
  await btn(page, 'Forward current').press('Space')
  await expect(page.locator('.diagnosisResult')).toContainText('Correct')
  await btn(page, 'D2 ↓ to D8 ↑ · 158 ticks').click()
  await expect(page.locator('.cursor strong')).toHaveAttribute(
    'title',
    'A: 1600000 ticks · B: 1600158 ticks',
  )
  await expect(page.locator('.cursor')).toContainText('Δt 9.875 µs')
  await page.getByTitle('Diagnostics').click()
  for (const [name, leads, value, guess, code] of [
    ['02 Mystery A', 'd14 − d12', '-5.000 V', 'Open return', 'REVERSE_BIAS'],
    ['03 Mystery B', 'd12 − d14', 'Floating', 'Open return', 'OPEN_RETURN'],
    ['04 Mystery C', 'c12 − e12', '0.000 V', 'Bypassed LED', 'SAME_STRIP'],
  ]) {
    await page.getByTitle('Open the four notebook replays').click()
    const trace = await inspect(page, name)
    expect(trace.serial).toEqual(reference.serial)
    expect(trace.signals.at(-1).bits.D8).toBe(1)
    expect(trace.signals.at(-1).values.LED1).toBe(0)
    await btn(page, 'Probe ' + leads).click()
    await expect(page.locator('.lcd')).toHaveText(value)
    expect(
      await page
        .locator('[data-probe]')
        .evaluateAll((els) => els.map((e) => e.getAttribute('data-probe'))),
    ).toEqual(leads.split(' − '))
    await expect(page.getByTitle('Undo')).toBeDisabled()
    await page.getByTitle('Diagnostics').click()
    await btn(page, guess).click()
    await expect(page.locator('.finding')).toHaveAttribute('data-code', code)
    await expect(page.locator('.diagnosisResult')).toContainText(
      code === 'REVERSE_BIAS' ? 'You chose Open return' : 'Correct',
    )
    await btn(page, 'Log reading').click()
  }
  await btn(page, 'R1 current').click()
  await expect(page.locator('.lcd')).toHaveText('4.878 mA')
  await page.getByTitle('Reverse current direction').click()
  await expect(page.locator('.lcd')).toHaveText('-4.878 mA')
  await page.getByTitle('Diagnostics').click()
  await btn(page, 'Probe c12 − e12').click()
  await page.getByTitle('Reset and power off').click()
  await expect(page.locator('.lcd')).toHaveText('0.000 Ω')
  await page.getByTitle('Lab notebook').click()
  await expect(notes).toHaveValue(
    /My prediction\n.*REVERSE_BIAS.*OPEN_RETURN.*Cathode d14 floating.*SAME_STRIP.*R1 4\.878 mA/s,
  )
})

test.describe('touch fault investigation', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })
  test('offline probes, a repair and Undo track the live circuit without stale cursors', async ({
    page,
    context,
  }) => {
    await page.goto('./?lab=4#notebook')
    await page.waitForFunction(() => !!navigator.serviceWorker.controller)
    await context.setOffline(true)
    await btn(page, 'Replay 03 Mystery B').tap()
    await expect(page.locator('.power')).toHaveText('Paused')
    await btn(page, 'Open return').tap()
    await btn(page, 'Cathode d14 floating').tap()
    await expect(page.locator('.lcd')).toHaveText('Floating')
    await expect(page.locator('[data-probe="GND"]')).toBeInViewport()
    await expect(page.locator('[data-contact="a14"]')).toBeVisible()
    // Rotating a phone must not leave the close-up off-screen or collapse
    // the diagnostic controls to the height of the tab bar.
    await page.setViewportSize({ width: 844, height: 390 })
    await expect(page.locator('.lcd')).toBeInViewport()
    for (const id of ['GND', 'd14'])
      await expect(page.locator(`[data-probe="${id}"] text`)).toBeInViewport({ ratio: 1 })
    await page.getByTitle('Diagnostics').tap()
    await expect(btn(page, 'Probe d12 − d14')).toBeInViewport()
    await page.setViewportSize({ width: 390, height: 844 })
    await page.getByTitle('Reduce instruments').tap()
    await page.getByTitle('Lab guide and inspector').tap()
    await page.locator('.guide .fault').tap()
    await btn(page, 'LED1 current').tap()
    await expect(page.locator('.lcd')).toHaveText('0.000 mA')
    await page.getByTitle('Wire', { exact: true }).tap()
    await btn(page, 'By name').tap()
    await page.getByLabel('Start socket').fill('GND')
    await page.getByLabel('End socket').fill('a14')
    await btn(page, 'Connect').tap()
    await expect(page.locator('.lcd')).toHaveText('2.899 mA')
    await page.getByTitle('Diagnostics').tap()
    await expect(page.locator('.diagnostics')).toContainText('No active electrical warnings')
    await expect(page.getByTitle('Place both cursors on Logic')).toHaveCount(0)
    await expect(page.locator('.observation tbody tr')).toHaveCount(1)
    await page.getByTitle('Undo').tap()
    await expect(page.locator('.finding')).toHaveAttribute('data-code', 'OPEN_RETURN')
    expect(await page.locator('.diagnostics').evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
      true,
    )
  })
})
