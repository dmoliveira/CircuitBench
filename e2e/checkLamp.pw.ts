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
