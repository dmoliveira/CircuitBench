import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'

test('notebook replays use the same inputs, keep notes and leave editable circuits', async ({
  page,
}) => {
  // Start on a different sketch. A challenge must load its own firmware.
  await page.goto('./?lab=1')
  await page.getByTitle('Step 1 ms').click()
  await page.getByTitle('Lab notebook').click()
  await page.getByRole('button', { name: /Seven-segment display/ }).click()
  const notes = page.getByLabel('Lab notes')
  await notes.fill('Prediction: same command')
  const measured = page.locator('.displayFace strong')
  const pair = async (anode: boolean) => {
    const results = []
    for (const fault of [false, true]) {
      const n = (anode ? 3 : 1) + Number(fault)
      await expect(notes).toHaveValue('Prediction: same command')
      await page.getByRole('button', { name: new RegExp(`Replay 0${n} `) }).click()
      await expect(page.locator('.project span')).toHaveText(new RegExp(`^0${n} `))
      await expect(page.locator('.power')).toHaveText('Paused', { timeout: 10000 })
      await expect(measured).toHaveText(`Measured ${fault ? 0 : 8}`)
      await expect(page.locator('.terminal pre')).toContainText(`${anode ? 'CA' : 'CC'} 8. mask FF`)
      const pending = page.waitForEvent('download')
      await page.getByTitle('Export trace JSON').click()
      const trace = JSON.parse(readFileSync(await (await pending).path(), 'utf8'))
      expect(trace.endPs).toBe('441300875000')
      expect(trace.signals.at(-1).values.DIS1G).toBeCloseTo(fault ? 0 : 3 / 1035, 12)
      results.push({
        serial: trace.serial,
        adc: trace.adc,
        ticks: trace.signals.map((s: { tPs: string }) => s.tPs),
      })
      if (n < 4) await page.getByTitle('Lab notebook').click()
    }
    expect(results[0]).toEqual(results[1])
  }
  await pair(false)
  await pair(true)
  await page.getByTitle('Wire', { exact: true }).click()
  await page.getByRole('button', { name: 'By name' }).click()
  await page.getByLabel('Start socket').fill('D5')
  await page.getByLabel('End socket').fill('a8')
  await page.getByRole('button', { name: 'Connect', exact: true }).click()
  await expect(measured).toHaveText('Measured 8')
  await page.getByTitle('Undo').click()
  await expect(measured).toHaveText('Measured 0')
})

test('the same serial 8 turns into a measured 0 on an open middle bar and Undo restores current', async ({
  page,
}) => {
  await page.goto('./?lab=26')
  const run = page.locator('.run')
  const display = page.locator('.displayFace strong')
  const text = page.locator('.terminal pre')
  await run.click()
  await expect(text).toHaveText('CC 8 mask 7F')
  await expect(display).toHaveText('Measured 8')
  await expect(page.locator('.readouts')).toContainText('20.290')
  await run.click()
  await page.locator('rect[data-id=DIS1]').click()
  const details = page.locator('.pathDetail')
  await page.getByRole('button', { name: 'Trace segment dp' }).click()
  await expect(details).toContainText('0.000 mA')
  await expect(details).toContainText('Inspect R8')
  await page.getByRole('button', { name: 'Trace segment g' }).click()
  await expect(details).toContainText('g · Pin 10')
  await expect(details).toContainText('2.899 mA')
  await expect(details).toContainText('d14 · 2.029 V')
  await page.getByRole('button', { name: 'Inspect W7' }).click()
  await page.getByRole('button', { name: 'Disconnect wire' }).click()
  await expect(text).toHaveText('CC 8 mask 7F')
  await expect(display).toHaveText('Measured 0')
  await expect(page.locator('.fault').first()).toContainText('Floating segment: g (d14)')
  await page.getByTitle('Multimeter').click()
  await expect(page.locator('.lcd')).toHaveText('Floating')
  await page.getByRole('button', { name: 'Branch current' }).click()
  await expect(page.getByLabel('Current branch')).toHaveValue('DIS1G')
  await expect(page.locator('.lcd')).toHaveText('0.000 mA')
  const file = page.waitForEvent('download')
  await page.getByTitle('Export trace JSON').click()
  const trace = JSON.parse(readFileSync(await (await file).path(), 'utf8'))
  expect(trace.signals.at(-1).values).toMatchObject({ DIS1G: 0, d14: null })
  expect(trace.signals.at(-2).values.DIS1G).toBeCloseTo(3 / 1035, 12)
  await page.getByTitle('Undo').click()
  await expect(display).toHaveText('Measured 8')
  await expect(page.locator('.lcd')).toHaveText('2.899 mA')
  await page.getByLabel('Current branch').selectOption('I:D5')
  await expect(page.locator('.lcd')).toHaveText('-2.899 mA')
  await page.getByRole('button', { name: 'Schematic' }).click()
  await expect(page.locator('.schematic')).toContainText('DIS1 · g · 2 V')
})

test('common anode needs new wiring, reverses current at the driver and keeps the same pattern', async ({
  page,
}) => {
  await page.goto('./?lab=26')
  await page.getByTitle('Step 1 ms').click()
  await page.locator('rect[data-id=DIS1]').click()
  await page.getByLabel('Common terminal').selectOption('digitCA')
  await expect(page.locator('.displayFace strong')).toHaveText('Measured Dark')
  await expect(page.locator('.fault').first()).toContainText('Common polarity is reversed')
  await page.getByRole('button', { name: 'Move W9 to i2 · 5 V' }).click()
  await page.locator('.run').click()
  await expect(page.locator('.terminal pre')).toContainText('CA 8 mask 7F')
  await page.locator('.run').click()
  await expect(page.locator('.displayFace strong')).toHaveText('Measured 8')
  await expect(page.locator('.pathDetail')).toContainText('d14 · 2.971 V')
  await page.getByTitle('Multimeter').click()
  await page.getByRole('button', { name: 'Branch current' }).click()
  await expect(page.locator('.meterMode')).toContainText('d16 → d14')
  await page.getByLabel('Current branch').selectOption('I:D5')
  await expect(page.locator('.lcd')).toHaveText('2.899 mA')
  await page.getByTitle('Reset and power off').click()
  await expect(page.locator('.displayFace strong')).toHaveText('Power off')
  await page.getByTitle('Undo').click()
  await page.getByTitle('Undo').click()
  await expect(page.locator('.displayFace')).toContainText('Common cathode')
})

test.describe('display on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })
  test('SVG fallback, live wiper and decimal point agree with the last mask after changing digits', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      const original = HTMLCanvasElement.prototype.getContext
      HTMLCanvasElement.prototype.getContext = new Proxy(original, {
        apply(fn, self, args) {
          return args[0] === 'webgl2' ? null : Reflect.apply(fn, self, args)
        },
      })
    })
    await page.goto('./?lab=26')
    await expect(page.locator('.fallback')).toBeVisible()
    await page.locator('.run').tap()
    await page.getByRole('switch', { name: 'S1', exact: true }).tap()
    await page.getByTitle('Lab guide and inspector').tap()
    await page.getByRole('button', { name: /Dial B ·/ }).tap()
    await expect(page.locator('.displayFace strong')).toHaveText('Measured B.')
    await page.getByTitle('Hide inspector').tap()
    await expect(page.locator('.terminal pre')).toContainText('CC B. mask FC')
    await page.locator('.run').tap()
    const bars = page.locator('rect[data-id=DIS1] ~ polygon')
    await expect(bars).toHaveCount(8)
    await expect(bars.nth(0)).toHaveAttribute('fill', 'rgb(70 42 33)')
    await expect(bars.nth(7)).not.toHaveAttribute('fill', 'rgb(70 42 33)')
    await page.locator('rect[data-id=DIS1]').tap()
    await page.getByRole('button', { name: 'Trace segment dp' }).tap()
    await expect(page.locator('.pathDetail')).toContainText('dp · Pin 5')
    await expect(page.locator('.pathDetail')).toContainText('2.899 mA')
  })
})
