import { expect, test, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'

async function download(page: Page, title: string) {
  const file = page.waitForEvent('download')
  await page.getByTitle(title).click()
  return readFileSync(await (await file).path(), 'utf8')
}

test('the loop misses a click between reads, while a measured interrupt places two Logic cursors', async ({
  page,
}) => {
  await page.goto('./?lab=28')
  await page.getByTitle('Step 1 ms').click()
  await page.getByRole('button', { name: 'ENC1 CW one click' }).click()
  const rows = page.locator('.irqRow')
  await expect(rows.first()).toContainText('0/4')
  await expect(rows.last()).toContainText('4/4')
  await expect(page.locator('.irqLamps')).toContainText('2.029 mA')
  await expect(page.locator('.irqInstrument .spiBar output')).toHaveText('TX · P 0 I 4')
  await page.getByLabel('Input change', { exact: true }).selectOption({ index: 0 })
  await expect(page.getByTitle('Measure Poll delay in Logic')).toBeDisabled()
  await page.getByTitle('Change interrupt time window').click()
  await expect(page.locator('.irqInstrument .spiStatus')).toContainText('0 D12 reads')
  await page.getByRole('button', { name: 'Log reading' }).click()
  const csv = (await download(page, 'Export interrupt timing CSV')).trim().split('\n')
  expect(csv).toHaveLength(5)
  expect(csv[1]).toBe('80001,1,1,0,1,1,none,,,observed,80083,82,0,,144001,change,0,0')
  await page.getByTitle('Measure ISR delay in Logic').click()
  await expect(page.locator('.cursor strong')).toHaveAttribute(
    'title',
    'A: 80001 ticks · B: 80083 ticks',
  )
  await expect(page.locator('.cursor')).toContainText('Δt 5.125 µs')
  await expect(page.locator('.cursor')).toContainText('D11 0→1')
  const vcd = await download(page, 'Export VCD')
  expect(vcd).toContain(`#${80083 * 62500}\n1"`)
  await page.getByTitle('Lab notebook').click()
  await expect(page.getByLabel('Lab notes')).toHaveValue(
    /11 → 01 · Poll D10 0\/4 · No marker · ISR D11 4\/4 · 5\.125 µs/,
  )
})

test('one fast click, a two-bit skip, undersampling and bounce give distinct wire and sketch results', async ({
  page,
}) => {
  await page.goto('./?lab=28#notebook')
  const cases = [
    ['01 Busy', '0/4', '4/4', 'P 0 I 4'],
    ['02 Quick', '4/4', '4/4', 'P 4 I 4'],
    ['03 Skip', '3/4', '4/4', 'P 2 I 4 X 1/0'],
    ['04 Alias', '4/12', '12/12', 'P -4 I 12'],
    ['05 Bounce', '4/20', '20/20', 'P 4 I 4'],
  ]
  for (const [name, poll, isr, serial] of cases) {
    await page.getByRole('button', { name: `Replay ${name}` }).click()
    await expect(page.locator('.power')).toHaveText('Paused')
    await expect(page.locator('.irqRow').first()).toContainText(poll)
    await expect(page.locator('.irqRow').last()).toContainText(isr)
    await expect(page.locator('.irqInstrument .spiBar output')).toHaveText('TX · ' + serial)
    if (name === '02 Quick') {
      await page.getByLabel('Input change', { exact: true }).selectOption({ index: 0 })
      await page.getByTitle('Measure Poll delay in Logic').click()
      await expect(page.locator('.cursor strong')).toHaveAttribute(
        'title',
        'A: 80000 ticks · B: 84854 ticks',
      )
      await expect(page.locator('.cursor')).toContainText('D10 0→1')
      await page.getByTitle('Interrupts', { exact: true }).click()
    }
    if (name === '04 Alias') {
      await page.getByTitle('Encoder decoder').click()
      await expect(page.locator('.phaseInstrument output')).toContainText('+12 net steps')
      await page.getByTitle('Interrupts', { exact: true }).click()
    }
    await page.getByTitle('Open the six notebook replays').click()
  }
  await page.getByRole('button', { name: 'Replay 06 Dark LED' }).click()
  await expect(page.locator('.power')).toHaveText('Paused')
  const trace = JSON.parse(await download(page, 'Export trace JSON'))
  expect(trace.signals.at(-1).bits.D9).toBe(1)
  expect(trace.signals.at(-1).values.LED2).toBe(0)
  await page.getByTitle('Multimeter').click()
  await page.getByRole('button', { name: 'Branch current' }).click()
  await expect(page.locator('.lcd')).toHaveText('0.000 mA')
  await page.getByTitle('Wire', { exact: true }).click()
  await page.getByText('By name', { exact: true }).click()
  await page.getByLabel('Start socket').fill('e16')
  await page.getByLabel('End socket').fill('f16')
  await page.getByRole('button', { name: 'Connect', exact: true }).click()
  await expect(page.locator('.lcd')).toHaveText('2.029 mA')
  await page.getByTitle('Undo').click()
  await expect(page.locator('.lcd')).toHaveText('0.000 mA')
})

test.describe('portable interrupt traces', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })
  test('touch controls, offline recovery and replay keep the fast comparison', async ({
    page,
    context,
  }) => {
    await page.goto('./?lab=28')
    await page.waitForFunction(() => !!navigator.serviceWorker.controller)
    await context.setOffline(true)
    await page.reload()
    await page.getByRole('switch', { name: 'DS1.1', exact: true }).tap()
    await page.getByTitle('Step 1 ms').tap()
    await page.getByRole('button', { name: 'ENC1 CW one click' }).tap()
    await expect(page.locator('.irqInstrument .shortTx')).toHaveText('TX · P 4 I 4')
    await expect(page.locator('.irqInstrument .spiBar')).toContainText('1 ms set')
    const trace = await download(page, 'Export trace JSON')
    const csv = await download(page, 'Export interrupt timing CSV')
    await expect(page.locator('.saveState')).toHaveText('Saved locally')
    await page.reload()
    await page.getByTitle('Projects and examples').tap()
    await page.getByRole('button', { name: /Replay from reset · 4 events/ }).tap()
    await expect(page.locator('.power')).toHaveText('Paused')
    expect(await download(page, 'Export trace JSON')).toBe(trace)
    expect(await download(page, 'Export interrupt timing CSV')).toBe(csv)
  })
})
