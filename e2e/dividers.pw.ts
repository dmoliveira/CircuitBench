import { expect, test, type Page } from '@playwright/test'

const guide = (p: Page) => p.getByRole('region', { name: 'Compare divider loads' })
const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
async function result(p: Page) {
  await p.getByTitle('Lab notebook').click()
  await button(p, 'One-page result').click()
}

test('a divider prediction steps once; the loaded voltage changes before the ADC catches up', async ({
  page: p,
}) => {
  await p.addInitScript(() => {
    const post = Worker.prototype.postMessage
    let hold = true
    Worker.prototype.postMessage = function (data) {
      if (hold && data.type === 'edit') {
        hold = false
        window.addEventListener('apply-load', () => post.call(this, data), { once: true })
      } else Reflect.apply(post, this, arguments)
    }
  })
  await p.goto('./?lab=5')
  const panel = guide(p)
  await expect(panel).toContainText('Predict A0')
  await expect(panel).not.toContainText('2.500 V')
  await expect(p.locator('.lcd')).toHaveText('10.000 kΩ')
  await button(p, 'Above half').press('Space')
  await expect(panel).toContainText('You chose: Above half. Measured: Half')
  await expect(panel).toContainText('2.500000 V → 512 · tick 3260')
  await expect(button(p, 'Undo')).toBeDisabled()
  await expect(button(p, 'Add R3')).toBeFocused()
  await button(p, 'Add R3').press('Enter')
  await expect(panel).toContainText('Updating')
  await expect(panel.getByRole('table')).toHaveCount(0)
  await result(p)
  await expect(p.locator('.resultCapture')).toContainText('Waiting for the updated bench')
  await button(p, 'Back to lab').click()
  await p.evaluate(() => window.dispatchEvent(new Event('apply-load')))
  await expect(panel).toContainText('Run for a new A0 sample')
  await expect(panel.locator('td')).toHaveText([
    '2.500 V',
    '1.667 V',
    '250.00 µA',
    '333.33 µA',
    '250.00 µA',
    '166.67 µA',
    '—',
    '166.67 µA',
  ])
  await expect(panel).toContainText('A0 −0.833 V · R1 +83.333 µA')
  await expect(button(p, 'Undo')).toHaveText('1')
  await button(p, '10 MΩ').press('Space')
  await expect(panel).toContainText('A0 −1.249 mV · R1 +124.94 nA')
  await expect(button(p, '10 MΩ')).toBeFocused()
  await panel.getByTitle('Measure R3 towards ground').click()
  await expect(p.locator('.lcd')).toHaveText('249.88 nA')
  await expect(p.getByLabel('Current branch')).toHaveValue('R3')
  await button(p, 'Run').click()
  await expect(panel).toContainText('2.498751 V → 511')
  await button(p, 'Remove R3').click()
  await expect(p.locator('.power')).toHaveText('Paused')
  await expect(p.locator('.lcd')).toHaveText('Removed')
  await expect(panel.locator('thead')).toContainText('Earlier · 10 MΩ')
  await button(p, 'Add R3').click()
  await expect(p.locator('.lcd')).toHaveText('249.88 nA')
  await button(p, 'Undo').click()
  await expect(p.locator('.lcd')).toHaveText('Removed')
  await button(p, 'Redo').click()
  await expect(p.locator('.lcd')).toHaveText('249.88 nA')
  await p.getByTitle('Reset and power off').click()
  await expect(panel).toContainText('Predict A0')
  await p.getByTitle('Step 1 ms').click()
  await expect(panel).toContainText('Not yet')
  await expect(button(p, 'Log pair')).toHaveCount(0)
  await button(p, 'Remove R3').click()
  await expect(button(p, 'Log pair')).toBeEnabled()
  await button(p, 'Code').click()
  await p.locator('.cm-content').click()
  await p.keyboard.insertText('// new draft')
  await button(p, 'Bench').click()
  await expect(panel).toContainText('Review the edited sketch')
  await expect(button(p, 'Log pair')).toHaveCount(0)
  await result(p)
  await expect(p.locator('.resultCapture')).toContainText('Review the edited sketch')
  await expect(button(p, 'Capture both loads')).toHaveCount(0)
})

test('reversing the top resistor keeps the current arrow; changing the base prevents a mismatched pair', async ({
  page: p,
}) => {
  await p.goto('./?lab=5')
  await p.locator('circle[data-id="R1"]').click()
  await button(p, 'Reverse leads').click()
  await button(p, 'Lab guide').click()
  await p.getByTitle('Step 1 ms').click()
  await button(p, 'Add R3').click()
  await guide(p).getByTitle('Measure R1 towards ground').click()
  await expect(p.locator('.meterDisplay')).toContainText('f8 → f14')
  await expect(p.locator('.lcd')).toHaveText('333.33 µA')
  await p.getByTitle('Reverse current direction').click()
  await expect(p.locator('.lcd')).toHaveText('-333.33 µA')
  await expect(button(p, 'Log pair')).toBeEnabled()
  await p.getByTitle('Inspect R1').click()
  const resistance = p.getByLabel('Resistance · Ω', { exact: true })
  await resistance.fill('5k')
  await resistance.press('Enter')
  await button(p, 'Lab guide').click()
  await expect(guide(p)).toContainText('2.500 V')
  await expect(button(p, 'Log pair')).toHaveCount(0)
  await result(p)
  await expect(button(p, 'Capture A')).toBeEnabled()
  await expect(button(p, 'Capture both loads')).toHaveCount(0)
  await button(p, 'Back to lab').click()
  await button(p, 'Schematic').click()
  await p.getByRole('button', { name: /W3 · A0/ }).click()
  await button(p, 'Disconnect wire').click()
  await expect(guide(p)).toContainText('Check the paths')
  await expect(guide(p).getByRole('table')).toHaveCount(0)
  await expect(button(p, 'Remove R3')).toHaveCount(0)
})

test.describe('offline divider', () => {
  test.use({ viewport: { width: 320, height: 568 }, hasTouch: true })
  test('starting loaded still puts the unloaded measurement in column A on the result sheet', async ({
    page: p,
    context,
  }) => {
    await p.goto('./?lab=6')
    await p.waitForFunction(() => !!navigator.serviceWorker.controller)
    await context.setOffline(true)
    await p.getByTitle('Lab guide and inspector').tap()
    await button(p, 'Half').tap()
    await expect(guide(p)).toContainText('Measured: Below half')
    await expect(button(p, 'Remove R3')).toBeInViewport({ ratio: 1 })
    await button(p, 'Remove R3').tap()
    await button(p, 'Log pair').tap()
    await p.getByTitle('Lab notebook').tap()
    await expect(p.getByLabel('Lab notes')).toHaveValue(
      /Without R3 · 2.500 V .*250.00 µA · tick 16000\n.*With R3 · 1.667 V .*166.67 µA · tick 16000/,
    )
    await button(p, 'One-page result').tap()
    await expect(button(p, 'Capture both loads')).toBeInViewport({ ratio: 1 })
    await button(p, 'Capture both loads').tap()
    const a = p.getByRole('region', { name: 'Measurement A' })
    const b = p.getByRole('region', { name: 'Measurement B' })
    await expect(a).toContainText('Without R3')
    await expect(a).toContainText('250.00 µA')
    await expect(b).toContainText('With R3')
    await expect(b).toContainText('333.33 µA')
    for (const card of [a, b]) await expect(card).toContainText('Tick 16000')
    expect(await a.locator('code').last().textContent()).not.toBe(
      await b.locator('code').last().textContent(),
    )
    await p.reload()
    await result(p)
    await expect(a).toContainText('2.500 V')
    await expect(b).toContainText('1.667 V')
    await expect(button(p, 'Capture both loads')).toHaveCount(0)
  })
})
