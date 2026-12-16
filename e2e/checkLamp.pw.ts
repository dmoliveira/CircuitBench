import { test, expect, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'

const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const dialog = (p: Page) => p.getByRole('dialog', { name: 'Button & LED check' })
async function capture(page: Page, label: string) {
  const pending = page.waitForEvent('download')
  if (label === 'Check JSON') await button(page, label).click()
  else await page.getByTitle(label).click()
  return readFileSync(await (await pending).path(), 'utf8')
}

test('observations, history, live warnings and the last check follow different parts of a repair', async ({
  page: p,
}) => {
  await p.goto('./?lab=1')
  const steps = p.locator('.stepsLabel')
  const evidence = p.locator('.pressEvidence')
  const status = p.locator('.guide .versionCheck')
  const check = async (passes: number) => {
    await button(p, 'Check my circuit').click()
    await expect(dialog(p)).toContainText(`${passes}/2 patterns passed`)
    await p.keyboard.press('Escape')
    await expect(status).toContainText(passes ? 'Passed · 2/2' : 'Needs repair · 0/2')
  }
  await expect(steps).toContainText('0 / 3')
  await button(p, 'Run').click()
  await expect(steps).toContainText('1 / 3')
  await p.keyboard.down('Space')
  await expect(evidence).toContainText('SW1 held')
  await expect(steps).toContainText('3 / 3')
  await p.keyboard.up('Space')
  await expect(p.locator('.readouts')).toContainText('0.000 mA')
  await expect(evidence).toContainText(/SW1 released · \d+\.\d{3} ms press/)
  await expect(evidence).toContainText('Last light · LED1 2.899 mA')
  await expect(evidence).toContainText('D2 low · 0.000 V → D8 high · 4.928 V')
  await button(p, 'Pause').click()
  await check(2)
  await button(p, 'Schematic').click()
  await p.getByRole('button', { name: /W2 · GND/ }).click()
  await button(p, 'Disconnect wire').click()
  await expect(steps).toContainText('1 / 3')
  await expect(status).toContainText('Not checked')
  await expect(evidence).toContainText('Completed earlier')
  await button(p, 'Run').click()
  await button(p, 'Schematic').focus()
  await p.keyboard.down('Space')
  await expect(evidence).toContainText('No light · LED1 0.000 mA')
  await expect(evidence).toContainText('D2 low · 0.000 V → D8 high · 5.000 V')
  await expect(p.locator('.guide .fault')).toContainText('Open return')
  await p.keyboard.up('Space')
  await expect(evidence).toContainText('released')
  await expect(steps).toContainText('2 / 3')
  await button(p, 'Pause').click()
  await button(p, 'Diagnostics').click()
  await expect(p.locator('.diagClear')).toContainText('SW1 released. The LED return at d14 is floating')
  await button(p, 'Check repair').click()
  await expect(dialog(p)).toContainText('Open return')
  const double = p.getByRole('table', { name: 'Double press' })
  await expect(double.getByRole('row').filter({ hasText: 'Skipped' })).toHaveCount(3)
  await expect(double.getByRole('row').nth(1)).toContainText('5.8125 µs')
  await button(p, 'Locate LED1 cathode on bench').click()
  await expect(status).toContainText('Needs repair')
  await expect(p.locator('[data-probe="d14"]')).toBeInViewport()
  const hint = p.locator('.meterHint')
  await expect(hint.locator('p')).toBeHidden()
  await hint.locator('summary').click()
  await expect(hint).toContainText('from GND to a14')
  await button(p, 'Undo').click()
  await expect(status).toContainText('Not checked')
  await expect(hint).toHaveCount(0)
  await check(2)
  await expect(steps).toContainText('1 / 3')
  await button(p, 'Redo').click()
  await expect(status).toContainText('Not checked')
  await check(0)
  await expect(evidence).not.toContainText('Last light')
})

test('the alternate reversed starter opens Lab 04 and the hint follows the actual LED leads', async ({
  page: p,
}) => {
  await p.goto('./?lab=1')
  await p.getByTitle('Projects and examples').click()
  await button(p, '04 Find the fault Reversed LED').click()
  await expect(p.locator('.paperMeta')).toContainText('LAB 04')
  await button(p, 'Check my circuit').click()
  await expect(dialog(p)).toContainText('Reverse bias')
  await button(p, 'Locate LED1 leads on bench').click()
  for (const pin of ['d14', 'd12']) await expect(p.locator(`[data-probe="${pin}"]`)).toBeInViewport()
  await p.locator('.meterHint summary').click()
  await expect(p.locator('.meterHint')).toContainText('anode (+) goes in d12')
  await button(p, 'Inspect LED1').click()
  await button(p, 'Reverse leads').click()
  await button(p, 'Lab guide').click()
  await expect(p.locator('.meterHint')).toHaveCount(0)
  await button(p, 'Check my circuit').click()
  await expect(dialog(p)).toContainText('2/2 patterns passed')
})

test('a momentary contact releases across focus and visibility changes, even with concurrent controls', async ({
  page: p,
}) => {
  await p.goto('./?lab=1')
  const hold = p.locator('.hold')
  const down = () => expect(hold).toHaveAttribute('aria-pressed', 'true')
  const up = () => expect(hold).toHaveAttribute('aria-pressed', 'false')
  await button(p, 'Run').click()
  await p.keyboard.down('Space')
  await down()
  await p.getByTitle('Serial monitor').click()
  const serial = p.getByLabel('Serial input')
  await serial.focus()
  await p.keyboard.up('Space')
  await up()
  await p.keyboard.press('Space')
  await expect(serial).toHaveValue(' ')
  await hold.focus()
  await p.keyboard.down('Enter')
  await down()
  await serial.focus()
  await up()
  await p.keyboard.up('Enter')
  await hold.hover()
  await p.mouse.down()
  await down()
  await p.keyboard.down('Space')
  await p.mouse.move(10, 10)
  await p.mouse.up()
  await down()
  await p.evaluate(() => window.dispatchEvent(new Event('blur')))
  await up()
  await p.keyboard.up('Space')
  await p.keyboard.down('Space')
  await down()
  await p.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, value: true })
    document.dispatchEvent(new Event('visibilitychange'))
    Reflect.deleteProperty(document, 'hidden')
  })
  await up()
  await p.keyboard.up('Space')
  await p.keyboard.down('Space')
  await down()
  await button(p, 'Code').click()
  const editor = p.locator('.cm-content')
  await editor.click()
  await p.keyboard.up('Space')
  await up()
  await p.keyboard.press('ControlOrMeta+a')
  await p.keyboard.press('ArrowLeft')
  await p.keyboard.press('Space')
  await expect(p.locator('.buildInfo')).toContainText('Edited source')
  const saved = p.waitForEvent('download')
  await button(p, 'Source').click()
  expect(readFileSync(await (await saved).path(), 'utf8')).toBe(
    ' ' + readFileSync('fixtures/firmware/ButtonLamp/ButtonLamp.ino', 'utf8'),
  )
  await expect(p.locator('.power')).toHaveText('Power off')
  await up()
})

test('the loaded HEX runs both checks, a clock-only sketch fails the double and an edited draft is blocked', async ({
  page,
}) => {
  await page.goto('./?lab=1')
  const check = button(page, 'Check my circuit')
  await check.press('Space')
  await expect(dialog(page)).toContainText('2/2 patterns passed')
  await expect(page.getByRole('table', { name: 'Double press' }).getByRole('row')).toHaveCount(5)
  const report = JSON.parse(await capture(page, 'Check JSON'))
  expect(report.hexSha256).toBe(
    createHash('sha256').update(readFileSync('fixtures/firmware/ButtonLamp.hex')).digest('hex'),
  )
  expect(report.attempts[0].changes[0]).toMatchObject({
    applied: 1600000,
    response: 1600158,
    input: 0,
    output: 1,
    disconnectedAmps: 0,
  })
  expect(report.attempts[0].changes[0].amps).toBeCloseTo(3 / 1035, 10)
  expect(report.attempts[1].scheduleMs).toEqual([29, 43, 76, 109])
  await page.keyboard.press('Escape')
  await expect(page.locator('.power')).toHaveText('Power off')
  await expect(page.getByTitle('Undo')).toBeDisabled()
  await button(page, 'Code').click()
  await page.locator('.cm-content').click()
  await page.keyboard.insertText(' // test')
  await check.click()
  await expect(dialog(page)).toContainText('Source changed')
  await expect(button(page, 'Log check')).toHaveCount(0)
  await page.keyboard.press('Escape')
  await page.locator('input[accept=".hex"]').setInputFiles('tests/fixtures/timed-lamp.hex')
  await expect(page.getByRole('dialog')).toContainText('Imported HEX has no verified source')
  await button(page, 'Replace source').click()
  await expect(page.locator('.codeActions')).toContainText('timed-lamp.hex')
  await check.click()
  await expect(dialog(page)).toContainText('1/2 patterns passed')
  await expect(dialog(page)).toContainText('D8 did not drive high within 2 ms')
  const timed = JSON.parse(await capture(page, 'Check JSON'))
  expect(timed.hexSha256).toBe(
    createHash('sha256').update(readFileSync('tests/fixtures/timed-lamp.hex')).digest('hex'),
  )
  expect(timed.attempts[0].changes[0].response).toBe(1601008)
  expect(timed.attempts[1].changes[0].response).toBeUndefined()
})

test.describe('offline lamp repair', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })
  test('requires a prediction, preserves the paused trace and tests actual undo/redo revisions', async ({
    page,
    context,
  }) => {
    await page.goto('./?lab=4#notebook')
    await page.waitForFunction(() => !!navigator.serviceWorker.controller)
    await context.setOffline(true)
    await page.getByLabel('Lab notes').fill('I suspect an open lead.')
    await button(page, 'Replay 03 Mystery B').tap()
    await expect(button(page, 'Open return')).toBeVisible()
    const check = button(page, 'Check repair')
    await expect(check).toHaveCount(0)
    await button(page, 'Open return').tap()
    const trace = await capture(page, 'Export trace JSON')
    await check.tap()
    await expect(dialog(page)).toContainText('0/2 patterns passed')
    await expect(dialog(page)).toContainText('Open return')
    await button(page, 'Log check').tap()
    await expect(button(page, 'Log check')).toBeDisabled()
    await page.getByTitle('Close', { exact: true }).tap()
    expect(await capture(page, 'Export trace JSON')).toBe(trace)
    await page.getByTitle('Reduce instruments').tap()
    await page.getByTitle('Wire', { exact: true }).tap()
    await button(page, 'By name').tap()
    await page.getByLabel('Start socket').fill('GND')
    await page.getByLabel('End socket').fill('a14')
    await button(page, 'Connect').tap()
    for (const [action, passes] of [
      ['', 2],
      ['Undo', 0],
      ['Redo', 2],
    ] as const) {
      if (action) await page.getByTitle(action, { exact: true }).tap()
      await check.tap()
      await expect(dialog(page)).toContainText(`${passes}/2 patterns passed`)
      if (!action) {
        await expect(dialog(page)).toContainText('D8 → R1 → LED1 → GND')
        await expect(dialog(page)).toContainText('9.875 µs')
        await button(page, 'Log check').tap()
        await dialog(page).locator('summary').tap()
        expect(await dialog(page).evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
      }
      await page.getByTitle('Close', { exact: true }).tap()
      await expect(page.locator('.power')).toHaveText('Paused')
    }
    await page.getByTitle('Lab notebook').tap()
    await expect(page.getByLabel('Lab notes')).toHaveValue(
      /I suspect an open lead\.\n.*0\/2 patterns passed.*Open return.*2\/2 patterns passed.*D8 1 at 1600158.*2\.899 mA/s,
    )
    expect(await page.evaluate(() => localStorage.getItem('cb-done-1-3'))).not.toBe('1')
  })
})
