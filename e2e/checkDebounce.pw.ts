import { test, expect, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'

const btn = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const dialog = (p: Page) => p.getByRole('dialog', { name: 'Debounce check' })
async function check(page: Page, passed: number) {
  await btn(page, 'Check debounce').click()
  await expect(dialog(page)).toContainText(`${passed}/4 patterns passed`, { timeout: 15000 })
  const pending = page.waitForEvent('download')
  await btn(page, 'Check JSON').click()
  const file = await pending
  expect(file.suggestedFilename()).toBe('CircuitBench-debounce-check.json')
  const r = JSON.parse(readFileSync(await file.path(), 'utf8'))
  expect(r).toMatchObject({
    schema: 'circuitbench.debounce-check/1',
    clockHz: 16000000,
    passed,
    delayWindow: { minMs: 18.4, maxMs: 21 },
  })
  expect(r.attempts).toHaveLength(4)
  return r
}

test('the check observes raw chatter and a real imported filter with a broken and then restored LED path', async ({
  page,
}) => {
  await page.goto('./?lab=8')
  const raw = await check(page, 0)
  expect(raw.attempts[1].unexpected).toMatchObject({ tick: 720081, output: 1 })
  await expect(dialog(page)).toContainText('Unexpected D8 1 · LED1 2.899 mA')
  await page.keyboard.press('Escape')
  await btn(page, 'Schematic').click()
  await page.getByRole('button', { name: /W2 · GND/ }).click()
  await btn(page, 'Disconnect wire').click()
  await btn(page, 'Code').click()
  await page.locator('input[accept=".hex"]').setInputFiles('fixtures/firmware/Debounce.hex')
  await expect(page.locator('.codeActions')).toContainText('Imported Debounce.hex')
  const broken = await check(page, 1)
  expect(broken.attempts[1].issue).toContain('Open return')
  expect(broken.attempts[2]).toMatchObject({ goal: 'reject', through: [] })
  await btn(page, 'Replay 02 Bounce on my bench').click()
  await expect(page.locator('.power')).toHaveText('Paused')
  await expect(page.locator('.contactInstrument .spiWires b')).toHaveText(['14', '2', '2'])
  await page.getByTitle('Undo', { exact: true }).click()
  const repaired = await check(page, 4)
  expect(repaired.hexSha256).toEqual(broken.hexSha256)
  expect(repaired.hexSha256).not.toEqual(raw.hexSha256)
  expect(repaired.attempts[1].changes[0].amps).toBeCloseTo(3 / 1035, 9)
  await page.keyboard.press('Escape')
  await expect(page.getByTitle('Redo', { exact: true })).toBeEnabled()
})

test.describe('offline debounce check', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })
  test('four measurements preserve an unrelated phase replay until the learner chooses a specific pattern', async ({
    page,
    context,
  }) => {
    await page.goto('./?lab=9#notebook')
    await page.waitForFunction(() => !!navigator.serviceWorker.controller)
    await context.setOffline(true)
    await btn(page, 'Replay 05 Phase test').tap()
    await expect(page.locator('.power')).toHaveText('Paused')
    const trace = async () => {
      const pending = page.waitForEvent('download')
      await page.getByTitle('Export trace JSON').tap()
      return readFileSync(await (await pending).path(), 'utf8')
    }
    const before = await trace()
    const result = await check(page, 4)
    expect(result.hexSha256).toBe(
      createHash('sha256').update(readFileSync('fixtures/firmware/Debounce.hex')).digest('hex'),
    )
    expect(result.attempts[1].contacts[6]).toEqual({ requested: 821760, applied: 821761, input: 0 })
    expect(result.attempts[1].changes[0]).toMatchObject({
      applied: 720000,
      settled: 821761,
      response: 1148576,
    })
    await expect(dialog(page)).toContainText('D8 stayed low · lamp off')
    await btn(page, 'Log check').tap()
    await page.getByTitle('Close', { exact: true }).tap()
    expect(await trace()).toBe(before)
    await btn(page, 'Replays').tap()
    await expect(page.getByLabel('Lab notes')).toHaveValue(
      /4\/4 patterns passed.*settled at 821761.*20\.4259 ms/s,
    )
    await btn(page, 'Back to lab').tap()
    await btn(page, 'Check debounce').tap()
    await btn(page, 'Replay 04 Double on my bench').tap({ timeout: 15000 })
    await expect(page.locator('.contactInstrument .spiWires b')).toHaveText(['28', '4', '4'])
    const data = JSON.parse(await trace())
    expect(data.hash).toEqual(result.hexSha256)
    const responses = data.signals.filter(
      (s: { bits: { D8: number } }, i: number) =>
        i &&
        s.bits.D8 !== data.signals[i - 1].bits.D8 &&
        typeof data.signals[i - 1].bits.D8 === 'number',
    )
    expect(responses.map((s: { tPs: string }) => Number(s.tPs) / 62500)).toEqual(
      result.attempts[3].changes.map((e: { response: number }) => e.response),
    )
  })
})
