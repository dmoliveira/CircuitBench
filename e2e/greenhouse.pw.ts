import { expect, test, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'

async function download(page: Page, title: string) {
  const file = page.waitForEvent('download')
  await page.getByTitle(title).click()
  return readFileSync(await (await file).path(), 'utf8')
}

test('a historical split scan links to the correct ADC conversions and both physical scope cursors', async ({
  page,
}) => {
  await page.goto('./?lab=29#notebook')
  await page.getByRole('button', { name: 'Replay 06 Between reads' }).click()
  await expect(page.locator('.power')).toHaveText('Paused')
  await expect(page.locator('.scanStrip b')).toHaveText(['C', '3', '3', 'E', 'C', '3'])
  await page.getByRole('button', { name: /Scan 4 · .*A4 512 · A5 1023/ }).click()
  await expect(page.locator('.climateGlass strong')).toHaveText('A5 near rail')
  await expect(page.locator('.displayFace strong')).toHaveText('Measured 3')
  await page.getByTitle('Expand instruments').click()
  await expect(page.locator('.climateDetail')).toContainText('10.00 to 10.06 lx')
  await expect(page.locator('.climateDetail')).toContainText('A5 at tick 1284019 · Outside calibration')
  await page.getByRole('button', { name: 'Log reading' }).click()
  for (const [pin, event, voltage] of [
    ['A4', '7', '2.500012 V'],
    ['A5', '8', '5.000000 V'],
  ]) {
    await page.getByTitle(`Open ${pin} hold in ADC`).click()
    await expect(page.locator('.adcHistory strong')).toHaveText(`#${event} / 12`)
    await expect(page.locator('.adcResult')).toContainText(voltage)
    await page.getByTitle('Greenhouse dashboard').click()
  }
  await page.getByTitle('Mark both ADC holds on the oscilloscope').click()
  await expect(page.locator('.cursor strong')).toHaveAttribute(
    'title',
    'A: 1282227 ticks · B: 1284019 ticks',
  )
  await expect(page.locator('.cursor')).toContainText('Δt 112.00 µs')
  const trace = JSON.parse(await download(page, 'Export trace JSON'))
  expect(trace.scope.cursorPs).toEqual(
    trace.adc.slice(6, 8).map((s: { cycle: number }) => String(s.cycle * 62500)),
  )
  await page.getByTitle('Lab notebook').click()
  await expect(page.getByLabel('Lab notes')).toHaveValue(
    /A4 @1282227: .* → 512 · A5 @1284019: .* → 1023 · Δt 112 µs · GPIO E · DIS1 E/,
  )
})

test('repairing a missing bar lights g immediately and discards pre-edit scans', async ({ page }) => {
  await page.goto('./?lab=29#notebook')
  await page.getByRole('button', { name: 'Replay 07 Missing bar' }).click()
  await expect(page.locator('.power')).toHaveText('Paused')
  await expect(page.locator('.climateGlass b')).toHaveText(['8.', '0.'])
  await expect(page.locator('.climateGlass strong')).toHaveText('Check g')
  await expect(page.locator('.climateGlass small')).toHaveText('20.290 mA')
  const csv = (await download(page, 'Export greenhouse CSV')).trim().split('\n')
  expect(csv).toHaveLength(7)
  expect(csv.at(-1)).toContain(',255,191,')
  await page.getByTitle('Multimeter').click()
  await page.getByRole('button', { name: 'Branch current' }).click()
  await expect(page.getByLabel('Current branch')).toHaveValue('DIS1G')
  await expect(page.locator('.lcd')).toHaveText('0.000 mA')
  await page.getByTitle('Wire', { exact: true }).click()
  await page.getByText('By name', { exact: true }).click()
  await page.getByLabel('Start socket').fill('D5')
  await page.getByLabel('End socket').fill('a8')
  await page.getByRole('button', { name: 'Connect', exact: true }).click()
  await expect(page.locator('.lcd')).toHaveText('2.899 mA')
  await expect(page.locator('.displayFace strong')).toHaveText('Measured 8.')
  await page.getByTitle('Greenhouse dashboard').click()
  await expect(page.locator('.scanGap')).toContainText('After edit')
  await expect(page.getByTitle('Export greenhouse CSV')).toBeDisabled()
  await page.getByTitle('Undo').click()
  await expect(page.locator('.displayFace strong')).toHaveText('Measured 0.')
})

test.describe('greenhouse controls on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })
  test('presets, independent returns, paused LEDs and offline replay survive rotation', async ({
    page,
    context,
  }) => {
    await page.addInitScript(() => {
      HTMLCanvasElement.prototype.getContext = new Proxy(HTMLCanvasElement.prototype.getContext, {
        apply(fn, self, args) {
          return args[0] === 'webgl2' ? null : Reflect.apply(fn, self, args)
        },
      })
    })
    await page.goto('./?lab=29')
    await page.waitForFunction(() => !!navigator.serviceWorker.controller)
    await context.setOffline(true)
    await page.reload()
    await page.getByRole('button', { name: 'Set LDR1 to 500 lx' }).tap()
    await page.getByRole('button', { name: 'Set NTC1 to 35 °C' }).tap()
    await page.locator('.run').tap()
    await expect(page.locator('.climateGlass b')).toHaveText(['8.', '8.'])
    await page.getByRole('switch', { name: 'DS1.1 · Light return' }).tap()
    await expect(page.locator('.climateGlass strong')).toHaveText('A4 near rail')
    await page.setViewportSize({ width: 568, height: 320 })
    await page.getByRole('switch', { name: 'DS1.2 · Heat return' }).tap()
    await expect(page.locator('.climateGlass strong')).toHaveText('A4 + A5 near rail')
    await page.getByTitle('Open greenhouse replays').tap()
    await page.getByRole('button', { name: 'Replay 06 Between reads' }).tap()
    await expect(page.locator('.power')).toHaveText('Paused')
    const bars = page.locator('rect[data-id=DIS1] ~ polygon')
    await expect(bars).toHaveCount(8)
    for (const i of [4, 5, 7]) await expect(bars.nth(i)).toHaveAttribute('fill', 'rgb(70 42 33)')
    await expect(bars.nth(6)).not.toHaveAttribute('fill', 'rgb(70 42 33)')
    const csv = await download(page, 'Export greenhouse CSV')
    await page.setViewportSize({ width: 390, height: 844 })
    await expect(page.locator('.saveState')).toHaveText('Saved locally')
    await page.reload()
    await page.getByTitle('Projects and examples').tap()
    await page.getByRole('button', { name: /Replay from reset · 4 events/ }).tap()
    await expect(page.locator('.power')).toHaveText('Paused')
    expect(await download(page, 'Export greenhouse CSV')).toBe(csv)
  })
})
