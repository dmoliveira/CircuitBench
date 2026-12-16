import { expect, test, type Locator, type Page } from '@playwright/test'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { unzipSync } from 'fflate'

const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const timing = (p: Page) => p.getByRole('dialog', { name: 'Sensor timing' })
async function download(p: Page, action: Locator) {
  const file = p.waitForEvent('download')
  await action.click()
  return readFileSync(await (await file).path())
}

test('one tick changes the held pair; tied edges keep the earlier ADC value separate from scope', async ({
  page: p,
}) => {
  await p.goto('./?lab=29')
  await button(p, 'Timing').click()
  await button(p, 'Edge').click()
  await timing(p).getByText('Exact ticks and sampling order').click()
  const original = p.getByRole('region', { name: 'Original' })
  const start = p.getByRole('slider', { name: 'Start after 80 ms' })
  await start.press('ArrowLeft')
  await expect(start).toHaveAttribute('aria-valuetext', '139.0625 µs, 2225 ticks')
  await expect(original).toContainText('A4 1023')
  await p.getByTitle('Start after 80 ms +1 tick').click()
  await expect(original).toContainText('A4 512')
  await expect(original).toContainText('A5 1023')
  await expect(timing(p)).toContainText('a switch and a hold share a tick')
  const table = timing(p).getByRole('table')
  await expect(table.getByRole('row', { name: /Open DS1/ })).toContainText('1282227')
  const report = JSON.parse((await download(p, button(p, 'Timing JSON'))).toString())
  expect(report).toMatchObject({
    schema: 'circuitbench.sampling/1',
    clockHz: 16000000,
    requested: [
      { cycle: 1282226, id: 'DS1', value: 0 },
      { cycle: 1284018, id: 'DS1', value: 3 },
    ],
  })
  const [a, b] = report.trials
  expect(a.applied).toMatchObject([{ cycle: 1282227 }, { cycle: 1284019 }])
  expect(a.scans[3]).toMatchObject({
    light: { cycle: 1282227, code: 512 },
    heat: { cycle: 1284019, code: 1023 },
  })
  expect(b.scans[3]).toMatchObject({ light: { code: 1023 }, heat: { code: 512 } })
  await button(p, 'Log comparison').click()
  await p.getByTitle('Replay Original in a new project').click()
  await expect(p.locator('.power')).toHaveText('Paused')
  await expect(p.getByLabel('Greenhouse scan')).toHaveValue(String(a.scans[3].tick))
  await expect(p.locator('.scanGap')).toContainText('Voltage changed on a hold tick')
  await expect(button(p, '112 µs · Scope')).toBeDisabled()
  await p.getByTitle('Open A4 hold in ADC').click()
  await expect(p.locator('.adcResult')).toContainText('2.500012 V')
  await expect(p.locator('.adcActions')).toContainText('Changed at hold')
  await p.getByTitle('Lab notebook').click()
  await expect(p.getByLabel('Lab notes')).toHaveValue(
    /DS1 requested at 80 ms \+ 139\.125 µs for 112 µs.*Greenhouse: DS1 open 1282227 → 1284019.*GreenhouseGap: DS1 open 1282227 → 1284018/s,
  )
})

test.describe('offline sensor timing', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })
  test('an isolated comparison preserves the open recording and exports an editable delayed build', async ({
    page: p,
    context,
  }) => {
    await p.goto('./?lab=29#notebook')
    await p.waitForFunction(() => !!navigator.serviceWorker.controller)
    await context.setOffline(true)
    await p.reload()
    await button(p, 'Replay 06 Between reads').tap()
    await expect(p.locator('.power')).toHaveText('Paused')
    const trace = () => download(p, p.getByTitle('Export trace JSON'))
    const before = await trace()
    await button(p, 'Timing').tap()
    const delayed = p.getByRole('region', { name: '160 µs wait' })
    await expect(delayed).toContainText('272 µs gap')
    await expect(delayed).toContainText('E → C → 3')
    await expect(p.getByRole('region', { name: 'Original' })).toContainText('3 → 3 → 3')
    const data = await download(p, p.getByTitle('Download GreenhouseGap.cbench'))
    const files = unzipSync(data)
    expect(Buffer.from(files['Sketch.ino'])).toEqual(
      readFileSync('fixtures/firmware/GreenhouseGap/GreenhouseGap.ino'),
    )
    const hash = createHash('sha256').update(files['application.hex']).digest('hex')
    await p.setViewportSize({ width: 568, height: 320 })
    await p.getByTitle('Close', { exact: true }).tap()
    expect(await trace()).toEqual(before)
    await p.setViewportSize({ width: 390, height: 844 })
    await p.locator('input[accept=".cbench"]').setInputFiles({
      name: 'GreenhouseGap.cbench',
      mimeType: 'application/zip',
      buffer: data,
    })
    await expect(p.locator('.power')).toHaveText('Power off')
    await expect(p.locator('.saveState')).toHaveText('Saved locally')
    await p.reload()
    await p.getByTitle('Projects and examples').tap()
    await p.getByRole('button', { name: /Replay from reset · 2 events/ }).tap()
    await expect(p.locator('.power')).toHaveText('Paused')
    const replay = JSON.parse((await trace()).toString())
    expect(replay.hash).toBe(hash)
    expect(replay.adc.slice(6, 8)).toMatchObject([
      { cycle: 1282365, code: 512 },
      { cycle: 1286717, code: 1023 },
    ])
    await p.getByRole('button', { name: /Scan 4 · .*A4 512 · A5 1023/ }).tap()
    await button(p, '272 µs · Scope').tap()
    await expect(p.locator('.cursor strong')).toHaveAttribute(
      'title',
      'A: 1282365 ticks · B: 1286717 ticks',
    )
  })
})
