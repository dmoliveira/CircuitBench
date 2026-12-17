import { expect, test, type Page } from '@playwright/test'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { dialSource } from '../packages/board-c3'

const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const guide = (p: Page) => p.getByRole('region', { name: 'Sample IO0' })
const step = (p: Page) => guide(p).getByRole('button', { name: /Step 12 ms/ })

async function download(p: Page, title: string) {
  const file = p.waitForEvent('download')
  await p.getByTitle(title, { exact: true }).click()
  return readFileSync(await (await file).path(), 'utf8')
}

test('C3 raw samples cross the clipping threshold, follow the scope and keep two distinct measurements', async ({
  page: p,
}) => {
  await p.goto('./?lab=30')
  await expect(p.getByTitle('Select board')).toHaveAccessibleName('ESP32-C3')
  await expect(p.locator('.adcIdle')).toContainText('12-bit raw ADC')
  await p.getByTitle('Step 1 ms').click()
  await expect(p.locator('.adcResult')).toContainText('1.650000 V→2703/ 4095')
  await expect(p.getByRole('group', { name: '12-bit ADC result' }).getByRole('button')).toHaveCount(12)
  await button(p, 'Bit 11: 1, weight 2048').press('Enter')
  await expect(p.locator('.adcBin')).toHaveText('Bit 11 · 1 × 2048 = 2048 counts')
  await button(p, 'Bit 11: 1, weight 2048').press('Space')
  await expect(p.locator('.adcBin')).toContainText('1.649780 ≤ V < 1.650391 V')
  await button(p, 'Mark sample').click()
  await expect(p.getByLabel('Channel 1', { exact: true })).toHaveValue('IO0')
  const trace = JSON.parse(await download(p, 'Export trace JSON'))
  expect(trace.scope.cursorPs).toEqual(['20000000'])
  expect(trace.adc).toEqual([{ pin: 'IO0', cycle: 320, voltage: 1.65, code: 2703 }])
  expect(trace.adcMeta).toMatchObject({ bits: 12, fullScale: 2.5, calibrated: false })
  expect(trace.sourceSha256).toBe(createHash('sha256').update(dialSource).digest('hex'))
  await p.getByTitle('ADC samples').click()
  await button(p, 'Set 75 %').press('Space')
  await expect(guide(p)).toContainText('2.475000 V')
  await expect(button(p, 'Log sample')).toBeDisabled()
  await expect(p.locator('.adcHistory')).toContainText('Before last change')
  await step(p).press('Enter')
  await expect(guide(p)).toContainText('→ 4055')
  for (const [pct, volts, id] of [
    [76, '2.508000', 'A'],
    [100, '3.299670', 'B'],
  ] as const) {
    await button(p, `Set ${pct} %`).click()
    await step(p).click()
    await expect(guide(p)).toContainText(`Clipped${volts} V→ 4095`)
    await expect(p.locator('.adcBin')).toContainText('saturated at 4095')
    await button(p, 'Log sample').click()
    await p.getByTitle('Lab notebook').click()
    await expect(p.getByLabel('Lab notes')).toHaveValue(
      new RegExp(`RV1 ${pct}% .*Teaching tick .*${volts} V → 4095 .+saturated`),
    )
    await button(p, 'One-page result').click()
    await button(p, `Capture ${id}`).click()
    const card = p.getByRole('region', { name: `Measurement ${id}` })
    await expect(card).toContainText(`${volts} V → 4095`)
    await expect(card).toContainText('12-bit raw · 0–2.5 V · saturated')
    await expect(card).toContainText(`RV1 ${pct}%`)
    await button(p, 'Back to lab').click()
  }
  const csv = await download(p, 'Export ADC CSV')
  expect(csv).toContain('IO0,170080,12,ADC_ATTEN_DB_11,2.5,2.475,4055,0,0')
  expect(csv).toContain('2.508,4095,0,1')
  await p.getByTitle('Serial monitor').click()
  await expect(p.getByLabel('Serial output')).toContainText('2703 4055 4095 4095')
})

test('the C3 distinguishes a floating pin from zero and rejects unsupported ADC calls before execution', async ({
  page: p,
}) => {
  await p.goto('./?lab=30')
  await p.getByTitle('Step 1 ms').click()
  await expect(guide(p)).toContainText('2703')
  await button(p, 'Schematic').click()
  await p.getByRole('button', { name: /W3 · IO0/ }).click()
  await button(p, 'Disconnect wire').click()
  await button(p, 'Lab guide').click()
  await step(p).click()
  await expect(p.locator('.adcResult')).toContainText('Floating→2703fallback')
  await expect(button(p, 'Log sample')).toBeDisabled()
  await expect(guide(p)).toContainText('Check the IO0 wire')
  await p.getByTitle('Diagnostics').click()
  await expect(p.locator('.diagnostics')).toContainText('Sketch received held code 2703')
  await p.getByTitle('Undo').click()
  await step(p).click()
  await expect(guide(p)).toContainText('→ 2703')
  await expect(p.locator('.diagnostics')).not.toContainText('held code')
  await button(p, 'Code').click()
  await button(p, 'C3 examples').click()
  await button(p, 'Sample only').click()
  await button(p, 'Apply example').click()
  await p.getByTitle('Step 1 ms').click()
  await expect(guide(p)).toContainText('→ 2703')
  await p.getByTitle('Serial monitor').click()
  await expect(p.locator('.terminal')).toContainText('Waiting for a print statement')
  await p.getByLabel('Sketch source', { exact: true }).click()
  await p.keyboard.press('ControlOrMeta+a')
  await p.keyboard.insertText('void setup() {}\nvoid loop() {\n  Serial.println(analogRead(5));\n}')
  await button(p, 'Apply teaching sketch').click()
  await expect(p.getByRole('alert')).toContainText(/Line 3.*Only GPIO0/)
  await expect(p.getByTitle('Step 1 ms')).toBeDisabled()
})

test.describe('offline C3 dial', () => {
  test.use({ hasTouch: true, viewport: { width: 320, height: 568 } })
  test('find GPIO0 from the catalogue and replay a saved sweep with identical CSV', async ({
    page: p,
    context,
  }) => {
    await p.goto('./notebook/?q=GPIO0')
    await p.waitForFunction(() => !!navigator.serviceWorker.controller)
    await context.setOffline(true)
    await p.locator('article:visible').getByRole('link', { name: 'Open simulation' }).tap()
    await expect(p).toHaveURL(/\?lab=30$/)
    await p.getByTitle('Lab guide and inspector').tap()
    await button(p, 'Set 75 %').tap()
    await step(p).tap()
    await expect(guide(p)).toContainText('4055')
    await button(p, 'See bits').tap()
    await expect(button(p, 'Mark sample')).toBeInViewport({ ratio: 1 })
    await button(p, 'Dial controls').tap()
    await button(p, 'Set 76 %').tap()
    await step(p).tap()
    await expect(guide(p)).toContainText('4095')
    await button(p, 'See bits').tap()
    const csv = await download(p, 'Export ADC CSV')
    await p.getByTitle('Projects and examples').tap()
    const file = p.waitForEvent('download')
    await button(p, 'Export .cbench').tap()
    const path = await (await file).path()
    await p.getByTitle('Projects and examples').tap()
    await button(p, '07 Analogue input Analogue dial').tap()
    await expect(p.locator('.footCode')).toHaveText('ReadA0.hex')
    await p.getByTitle('Projects and examples').tap()
    const chooser = p.waitForEvent('filechooser')
    await button(p, 'Import .cbench').tap()
    await (await chooser).setFiles(path)
    await expect(p.locator('.toast')).toContainText('Project opened')
    await p.getByTitle('Projects and examples').tap()
    await p.getByRole('button', { name: /Replay from reset · 1 event/ }).tap()
    await expect(p.locator('.power')).toHaveText('Paused')
    await p.getByTitle('ADC samples').tap()
    await expect(p.locator('.adcResult')).toContainText('4095')
    expect(await download(p, 'Export ADC CSV')).toBe(csv)
  })
})
