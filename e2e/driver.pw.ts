import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { holdEdit } from './holdEdit'

const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const panel = (p: Page) => p.getByRole('region', { name: 'GPIO voltage drops' })
const red = (p: Page) => p.locator('.guide').getByRole('switch', { name: 'DS1.1' })

async function trace(p: Page) {
  const dl = p.waitForEvent('download')
  await p.getByTitle('Export trace JSON').click()
  return JSON.parse(readFileSync(await (await dl).path(), 'utf8'))
}

test('marked GPIO leads track the scope, including manual probes, without changing the circuit', async ({
  page: p,
}) => {
  const release = await holdEdit(p)
  await p.goto('./?lab=19')
  const guide = panel(p)
  const log = button(p, 'Log driver')
  const tips = p.locator('.probeTip text')
  const estimates = guide.locator('.driverAnswer strong')
  await expect(log).toBeDisabled()
  await p.getByTitle('Step 1 ms').click()
  await expect(guide).toContainText('D8 is low')
  await red(p).press('Space')
  await expect(guide).toContainText('Step or Run')
  await expect(log).toBeDisabled()
  await p.getByTitle('Step 1 ms').click()
  await expect(estimates).toHaveText(['24.84 Ω', '25.00 Ω'])
  await p.locator('.scopeGrid').press('End')
  const first = await trace(p)
  await button(p, 'Mark CH1 leads').press('Enter')
  await expect(tips).toHaveText(['+ b15', '− b21'])
  await button(p, 'Swap CH1 leads').press('Space')
  await expect(tips).toHaveText(['+ b21', '− b15'])
  await expect(p.locator('.cursor')).toContainText('b21−b15 -2.899 V')
  await guide.locator('summary').click()
  await expect(guide.locator('.driverMath')).toHaveText([
    'CH1 · 2.02899 − 4.92754 ≈ -2.899 V',
    'CH2 · 5.00000 − 4.92754 ≈ 0.072 V',
  ])
  await expect(guide).toContainText('−R1 × CH2 / CH1 = 25.00 Ω')
  await log.press('Enter')
  await button(p, 'Mark CH2 leads').press('Space')
  await expect(tips).toHaveText(['+ 5V', '− D8'])
  await button(p, 'Swap CH2 leads').click()
  await expect(tips).toHaveText(['+ D8', '− 5V'])
  await expect(p.locator('.cursor')).toContainText('D8−5V -0.072 V')
  await expect(estimates).toHaveText(['24.84 Ω', '25.00 Ω'])
  const both = await trace(p)
  expect(both.scope.probes).toEqual([
    { pin: 'b21', reference: 'b15' },
    { pin: 'D8', reference: '5V' },
  ])
  expect(both.scope.cursorPs).toEqual(first.scope.cursorPs)
  expect(both.signals).toEqual(first.signals)
  await expect(button(p, 'Undo')).toBeDisabled()
  await p.getByLabel('Channel 2 reference').selectOption('GND')
  await expect(tips).toHaveText(['+ D8', '− GND'])
  await expect(guide).toContainText('Use CH1 across R1')
  await expect(log).toBeDisabled()
  await button(p, 'Reset leads').click()
  await expect(tips).toHaveText(['+ 5V', '− D8'])
  expect(await trace(p)).toEqual(first)
  await button(p, '2 kΩ').press('Enter')
  await expect(guide).toContainText('Updating')
  await expect(guide.locator('.driverChannel strong')).toHaveText(['—', '—'])
  await expect(guide.locator('.driverMath')).toHaveCount(0)
  await expect(log).toBeDisabled()
  await release()
  await expect(estimates).toHaveText(['25.10 Ω', '25.00 Ω'])
  await expect(button(p, '2 kΩ')).toBeFocused()
  const edited = await trace(p)
  expect(edited.endPs).toBe(first.endPs)
  expect(edited.signals.at(-1)).toMatchObject({ rewired: true, tPs: first.endPs })
  await button(p, 'Undo').click()
  await expect(estimates).toHaveText(['24.84 Ω', '25.00 Ω'])
  await button(p, 'Redo').click()
  await expect(estimates).toHaveText(['25.10 Ω', '25.00 Ω'])
  await button(p, 'Schematic').click()
  await p.getByRole('button', { name: /W10 · GND/ }).click()
  await button(p, 'Disconnect wire').click()
  await expect(guide).toContainText('No current through R1')
  await expect(guide.locator('.driverChannel strong')).toHaveText(['0.000 V', '0.000 V'])
  await expect(log).toBeDisabled()
  await p.getByTitle('Lab notebook').click()
  await expect(p.getByLabel('Lab notes')).toHaveValue(
    /b21−b15 -2.899 V · 5V−D8 0.072 V .*24.84 Ω · tick \d+/,
  )
  await button(p, 'One-page result').click()
  await expect(p.getByLabel('Measurement source')).toHaveValue('D8 · Output resistance')
  await expect(button(p, 'Capture A')).toBeDisabled()
  await button(p, 'Back to lab').click()
  await button(p, 'Undo').click()
  await expect(log).toBeEnabled()
  await button(p, 'Code').click()
  await p.locator('.cm-content').click()
  await p.keyboard.insertText('// changed')
  await button(p, 'Bench').click()
  await expect(guide).toContainText('Review the edited sketch')
  await expect(log).toBeDisabled()
  await expect(estimates).toHaveCount(0)
})

test.describe('offline driver experiment', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })
  test('the signed readings survive rotation, another load and a local reload', async ({
    page: p,
    context,
  }) => {
    await p.goto('./?lab=19')
    await p.waitForFunction(() => !!navigator.serviceWorker.controller)
    await context.setOffline(true)
    const guide = p.getByTitle('Lab guide and inspector')
    const result = async () => {
      await p.getByTitle('Lab notebook').tap()
      await button(p, 'One-page result').tap()
    }
    await guide.tap()
    await red(p).tap()
    await p.getByTitle('Step 1 ms').tap()
    await expect(panel(p)).toContainText('24.84 Ω')
    await button(p, 'Mark CH2 leads').tap()
    await expect(p.locator('.probeTip text')).toHaveText(['+ 5V', '− D8'])
    await result()
    await button(p, 'Capture A').tap()
    await button(p, 'Back to lab').tap()
    await p.setViewportSize({ width: 568, height: 320 })
    await guide.tap()
    await button(p, '470 Ω').tap()
    await expect(panel(p)).toContainText('25.08 Ω')
    await button(p, 'Swap CH1 leads').tap()
    await expect(button(p, 'Log driver')).toBeInViewport({ ratio: 1 })
    await button(p, 'Log driver').tap()
    await button(p, 'Mark CH1 leads').tap()
    await expect(p.locator('.probeTip text')).toHaveText(['+ b21', '− b15'])
    await result()
    await button(p, 'Capture B').tap()
    await p.reload()
    await guide.tap()
    await expect(button(p, '470 Ω')).toHaveAttribute('aria-pressed', 'true')
    await expect(button(p, 'Mark CH1 leads')).toContainText('+b21−b15')
    await result()
    await expect(p.getByRole('region', { name: 'Measurement A' })).toContainText(
      'R1 1000 Ω · b15−b21 2.899 V · 5V−D8 0.072 V',
    )
    await expect(p.getByRole('region', { name: 'Measurement B' })).toContainText(
      'R1 470 Ω · b21−b15 -2.792 V · 5V−D8 0.149 V',
    )
  })
})
