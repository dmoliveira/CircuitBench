import { expect, test, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { holdEdit } from './holdEdit'

const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const trial = (p: Page, ms: number) => button(p, `Restart with S1 at ${ms} ms`)
const guide = (p: Page) => p.getByRole('region', { name: 'Serial delay experiment' })
const row = (p: Page) => guide(p).locator('tr[aria-current=true]')
const toggle = (p: Page) => p.locator('.guide').getByRole('switch', { name: 'S1', exact: true })

test('one press, three start times: inspect the right D and mark and log the actual ticks', async ({
  page: p,
}) => {
  await p.goto('./?lab=21')
  const mark = button(p, 'Mark delay')
  const log = button(p, 'Log delay')
  await p.getByTitle('Step 1 ms').click()
  await toggle(p).click()
  await p.getByTitle('Step 1 ms').click()
  await toggle(p).click()
  await expect(guide(p)).toContainText('final UP')
  await expect(log).toBeDisabled()
  await expect(mark).toBeDisabled()
  await p.getByTitle('Oscilloscope').click()
  await p.getByLabel('Time per division').selectOption('0.01')
  await p.getByLabel('Channel 2', { exact: true }).selectOption('5V')
  for (const [ms, rise, write, delay, state] of [
    [1, 16169, 185636, '10.592 ms', '10 startup bytes left'],
    [12, 192095, 192239, '9.00 µs', 'startup drained'],
    [11, 176172, 185627, '590.94 µs', 'last frame still sending'],
  ] as const) {
    await trial(p, ms).press('Enter')
    await expect(row(p).locator('td')).toHaveText([delay, ms === 1 ? '0.000 mA' : '2.899 mA'])
    await expect(trial(p, ms)).toBeFocused()
    await expect(guide(p)).toContainText(state)
    await button(p, 'Inspect D').click()
    await expect(p.getByRole('listbox').getByRole('option', { selected: true })).toHaveAccessibleName(
      /Byte 12, .*hex 44,/,
    )
    await mark.click()
    await expect(p.locator('.cursor')).toContainText('Δt ' + delay)
    await log.click()
    const file = p.waitForEvent('download')
    await p.getByTitle('Export trace JSON').click()
    const d = JSON.parse(readFileSync(await (await file).path(), 'utf8'))
    expect(d.scope.probes).toEqual(['D2', 'D8'].map((pin) => ({ pin, reference: 'GND' })))
    expect(d.scope.cursorPs.map(Number)).toEqual([rise * 62500, write * 62500])
    expect(d.serial[11]).toEqual({ cycle: write, byte: 68 })
    expect(d.serial.length).toBe(21)
  }
  await expect(guide(p).getByText('Earlier')).toHaveCount(2)
  await guide(p).locator('summary').click()
  await expect(guide(p)).toContainText('9455 ticks after the rise')
  await expect(guide(p)).toContainText('586.81 µs before')
  await p.getByTitle('Lab notebook').click()
  await expect(p.getByLabel('Lab notes')).toHaveValue(
    /10.592 ms .*185636.*\n.*9.00 µs .*192239.*\n.*590.94 µs .*185627/,
  )
})

test('restarting clears a closed switch, preserves edits and never combines different loads', async ({
  page: p,
}) => {
  const release = await holdEdit(p)
  await p.goto('./?lab=21#notebook')
  await button(p, 'Replay S1 at 12 ms').click()
  await expect(row(p)).toContainText('2.899 mA')
  await trial(p, 1).click()
  await expect(guide(p)).toContainText('Earlier')
  await p.locator('circle[data-id="R1"]').click()
  const field = p.getByLabel('Resistance · Ω', { exact: true })
  await field.fill('2k')
  await field.press('Enter')
  await button(p, 'Lab guide').click()
  await expect(guide(p)).toContainText('Updating')
  await expect(trial(p, 1)).toBeDisabled()
  await expect(button(p, 'Log delay')).toBeDisabled()
  await release()
  await expect(guide(p)).toContainText('unbroken trace')
  await expect(guide(p)).not.toContainText('Earlier')
  await toggle(p).click()
  await expect(toggle(p)).toBeChecked()
  await trial(p, 12).click()
  await expect(row(p)).toContainText('1.474 mA')
  await expect(toggle(p)).not.toBeChecked()
  await p.getByTitle('Lab notebook').click()
  await button(p, 'One-page result').click()
  await expect(button(p, 'Capture both delays')).toHaveCount(0)
  await button(p, 'Back to lab').click()
  await button(p, 'Undo').click()
  await expect(guide(p)).toContainText('unbroken trace')
  await trial(p, 12).click()
  await expect(row(p)).toContainText('2.899 mA')
  await toggle(p).click()
  await expect(guide(p)).toContainText('one closure')
  await expect(button(p, 'Inspect D')).toBeDisabled()
  await button(p, 'Code').click()
  await p.locator('.cm-content').click()
  await p.keyboard.insertText('// change')
  await button(p, 'Bench').click()
  await expect(guide(p)).toContainText('Review the edited sketch')
  await expect(trial(p, 11)).toBeDisabled()
})

test.describe('touch serial delay', () => {
  test.use({ viewport: { width: 320, height: 568 }, hasTouch: true })
  test('offline comparison captures startup and drained writes in order, with S1 at the byte', async ({
    page: p,
    context,
  }) => {
    await p.goto('./?lab=21')
    await p.waitForFunction(() => !!navigator.serviceWorker.controller)
    await context.setOffline(true)
    const result = async () => {
      await p.getByTitle('Lab notebook').tap()
      await button(p, 'One-page result').tap()
    }
    await p.getByTitle('Lab guide and inspector').tap()
    await trial(p, 12).tap()
    await expect(row(p)).toContainText('9.00 µs')
    await button(p, 'Mark delay').tap()
    await p.getByTitle('Zoom to cursors').tap()
    await expect(p.locator('.cursor')).toContainText('9.00 µs')
    await p.getByTitle('Reduce instruments').tap()
    await p.getByTitle('Lab guide and inspector').tap()
    await p.setViewportSize({ width: 568, height: 320 })
    await trial(p, 1).tap()
    await expect(row(p)).toContainText('10.592 ms')
    await expect(button(p, 'Log delay')).toBeInViewport({ ratio: 1 })
    await result()
    await button(p, 'Capture both delays').tap()
    await p.reload()
    await result()
    const a = p.getByRole('region', { name: 'Measurement A' })
    const b = p.getByRole('region', { name: 'Measurement B' })
    await expect(a).toContainText('10.592 ms')
    await expect(a).toContainText('LED1 0.000 mA')
    await expect(b).toContainText('9.00 µs')
    await expect(b).toContainText('LED1 2.899 mA')
    const pair = await p.evaluate(() => JSON.parse(sessionStorage.getItem('cb-result-1-20')!).readings)
    expect(pair[0].revision).toBe(pair[1].revision)
    for (const [i, reading] of pair.entries()) {
      expect(reading.tick).toBe(i ? 192239 : 185636)
      expect(reading.circuit.parts.find((x: { id: string }) => x.id === 'S1').setting).toBe(i)
    }
  })
})
