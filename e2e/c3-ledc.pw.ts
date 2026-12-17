import { expect, test, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { strFromU8, unzipSync } from 'fflate'
import { pwmSource } from '../packages/board-c3'

const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const guide = (p: Page) => p.getByRole('region', { name: 'IO4 PWM experiment' })
const step = (p: Page) => button(p, 'Step 8 ms')
async function download(p: Page, title: string) {
  const file = p.waitForEvent('download')
  await p.getByTitle(title, { exact: true }).click()
  return readFileSync(await (await file).path(), 'utf8')
}

test('IO4 trigger history, mean current and snapshots distinguish steady levels from a full pulse', async ({
  page: p,
}) => {
  await p.goto('./?lab=31')
  await expect(p.getByTitle('Select board')).toHaveAccessibleName('ESP32-C3')
  await expect(p.getByLabel('Channel 2', { exact: true })).toHaveValue('IO4')
  await p.getByTitle('Step 1 ms').click()
  await expect(p.locator('.measurements')).toContainText('Run longer')
  await expect(button(p, 'Log PWM')).toBeDisabled()
  await step(p).press('Space')
  await expect(guide(p)).toContainText('50% · 1000 Hz')
  await expect(guide(p)).toContainText('High 500 µs · Low 500 µs')
  await expect(guide(p).locator('dd')).toHaveText(['3.269 V', '1.634 V', '0.628 mA'])
  await expect(p.locator('.readouts strong')).toHaveText(['3.30 V', '3.27 V', '1.256 mA'])
  await expect(p.getByTitle('Mark high time')).toContainText('500.00 µs')
  await button(p, 'Mark cycle').press('Enter')
  const trace = JSON.parse(await download(p, 'Export trace JSON'))
  expect(trace.scope.cursorPs).toEqual(['8000000000', '9000000000'])
  expect(trace.scope.interval.channels[1].mean).toBeCloseTo(1.6342995169082126, 12)
  expect(trace.sourceSha256).toBe(createHash('sha256').update(pwmSource).digest('hex'))
  expect(trace.ledc).toMatchObject({ duty: 128, model: 'LEDC-1', highTicks: 8000 })
  await button(p, 'Next edge').press('Space')
  await expect(guide(p).locator('dd')).toHaveText(['0.000 V', '1.634 V', '0.628 mA'])
  const low = JSON.parse(await download(p, 'Export trace JSON'))
  expect(low.endPs).toBe('9500000000')
  expect(low.scope.cursorPs).toEqual([])
  await button(p, 'Log PWM').click()
  await button(p, 'Next edge').press('Enter')
  await expect(guide(p).locator('dd').first()).toHaveText('3.269 V')
  await p.getByTitle('Lab notebook').click()
  await expect(p.getByLabel('Lab notes')).toHaveValue(
    /code 128 .*0.628 mA .*128000–144000 .*IO4 now 0.000 V at tick 152000/,
  )
  await button(p, 'One-page result').click()
  await button(p, 'Capture A').click()
  await button(p, 'Back to lab').click()
  for (const [code, status, amps] of [
    [0, '0% · steady low', '0.000 mA'],
    [254, '99.219% · 1000 Hz', '1.246 mA'],
    [255, '100% · steady high', '1.256 mA'],
  ] as const) {
    await button(p, `Load duty ${code}`).press('Enter')
    await expect(p.locator('.power')).toHaveText('Power off')
    await expect(button(p, 'Log PWM')).toBeDisabled()
    await step(p).click()
    await expect(guide(p)).toContainText(status)
    await expect(guide(p).locator('dd').last()).toHaveText(amps)
    if (code === 254) {
      await expect(p.locator('.measurements')).toContainText('99.2%')
      await expect(guide(p)).toContainText('High 992.1875 µs · Low 7.8125 µs')
      await p.setViewportSize({ width: 1024, height: 720 })
      await p.getByTitle('Expand instruments').click()
      await expect(button(p, 'Load duty 254')).toBeInViewport({ ratio: 1 })
      await expect(button(p, 'Log PWM')).toBeInViewport({ ratio: 1 })
      await expect(guide(p).locator('.pulseTimes')).toBeInViewport({ ratio: 1 })
      await button(p, 'Next edge').click()
      await expect(guide(p).locator('dd').first()).toHaveText('0.000 V')
      await button(p, 'Next edge').click()
      await expect(guide(p).locator('dd').first()).toHaveText('3.269 V')
      const pulse = JSON.parse(await download(p, 'Export trace JSON'))
      expect(pulse.signals.slice(-2).map((r: { tPs: string }) => r.tPs)).toEqual([
        '8992187500',
        '9000000000',
      ])
    } else {
      await expect(guide(p)).not.toContainText('µs')
      await expect(button(p, 'Next edge')).toBeDisabled()
      await expect(p.locator('.measurements')).toContainText('Steady in view · no period')
      await expect(p.getByTitle('Mark one period')).toHaveCount(0)
    }
  }
  await button(p, 'Mark level').click()
  const level = JSON.parse(await download(p, 'Export trace JSON'))
  expect(level.scope.interval.channels[1].peakToPeak).toBe(0)
  await p.getByTitle('Lab notebook').click()
  await button(p, 'One-page result').click()
  await button(p, 'Capture B').click()
  const readings = p.locator('.resultEditor .resultReading')
  await expect(readings.first()).toContainText('50% · 1000 Hz')
  await expect(readings.first()).toContainText('High 500 µs · Low 500 µs')
  await expect(readings.last()).toContainText('100% · steady high')
  const hashes = await readings.locator('code').allTextContents()
  expect(hashes[0]).not.toBe(hashes[2])
  expect(hashes[1]).toBe(hashes[3])
})

test('the dimmer measures the open return, rejects an excessive duty and protects an edited sketch', async ({
  page: p,
}) => {
  await p.goto('./?lab=31')
  await step(p).click()
  await expect(guide(p)).toContainText('0.628 mA')
  await button(p, 'Schematic').click()
  await p.getByRole('button', { name: /W2 · GND/ }).click()
  await button(p, 'Disconnect wire').click()
  await button(p, 'Lab guide').click()
  await expect(button(p, 'Log PWM')).toBeDisabled()
  await step(p).click()
  await expect(guide(p).locator('dd')).toHaveText(['3.300 V', '1.650 V', '0.000 mA'])
  await p.getByTitle('Undo').click()
  await step(p).click()
  await expect(guide(p)).toContainText('0.628 mA')
  await button(p, 'Code').click()
  await button(p, 'C3 examples').click()
  await button(p, 'Fast pulses').click()
  await button(p, 'Apply example').click()
  await step(p).click()
  await expect(guide(p)).toContainText('50% · 2000 Hz')
  await expect(guide(p)).toContainText('High 250 µs · Low 250 µs')
  await expect(guide(p)).toContainText('High 4000/8000 ticks')
  await button(p, 'Load duty 64').click()
  await expect(p.getByRole('dialog')).toContainText('Replace source?')
  await p.keyboard.press('Escape')
  await p.getByLabel('Sketch source', { exact: true }).click()
  await p.keyboard.press('ControlOrMeta+a')
  await p.keyboard.insertText(pwmSource.replace('4, 128', '4, 256'))
  await button(p, 'Apply teaching sketch').click()
  await expect(p.getByRole('alert')).toContainText(/Line 4.*0–255/)
  await expect(button(p, 'Load duty 64')).toBeDisabled()
  await expect(step(p)).toBeDisabled()
  await expect(button(p, 'Log PWM')).toBeDisabled()
})

test.describe('offline C3 PWM', () => {
  test.use({ hasTouch: true, viewport: { width: 320, height: 568 } })
  test('a phone can compare two levels and replay the same IO4 history offline', async ({
    page: p,
    context,
  }) => {
    await p.goto('./notebook/?q=ledcWrite')
    const card = p.locator('article:visible')
    await expect(card.getByRole('heading')).toHaveText('C3 LEDC dimmer')
    await p.waitForFunction(() => !!navigator.serviceWorker.controller)
    await context.setOffline(true)
    await card.getByRole('link', { name: 'Open simulation' }).tap()
    await button(p, 'Code').tap()
    await button(p, 'C3 examples').tap()
    await button(p, 'Two levels').tap()
    await button(p, 'Apply example').tap()
    await button(p, 'Bench').tap()
    await button(p, 'PWM controls').tap()
    for (const m of ['25% · 1000 Hz', '75% · 1000 Hz']) {
      await step(p).tap()
      await expect(guide(p)).toContainText(m)
      await expect(button(p, 'Log PWM')).toBeInViewport({ ratio: 1 })
    }
    await button(p, 'Mark cycle').tap()
    const original = JSON.parse(await download(p, 'Export trace JSON'))
    expect(original.ledc.activeSinceTick).toBe(176000)
    expect(original.scope.cursorPs).toEqual(['15000000000', '16000000000'])
    await p.getByTitle('Projects and examples').tap()
    const file = p.waitForEvent('download')
    await button(p, 'Export .cbench').tap()
    const files = unzipSync(readFileSync(await (await file).path()))
    const lock = JSON.parse(strFromU8(files['part-lock.json']))
    expect(lock.execution.ledc).toBe('LEDC-1')
    expect(lock.image).toBe(original.sourceSha256)
    await p.reload()
    await p.getByTitle('Projects and examples').tap()
    await p.getByText('Replay details', { exact: true }).tap()
    await expect(p.getByRole('region', { name: 'Replay details' })).toContainText('LEDC-1')
    await p.getByRole('button', { name: /Replay from reset/ }).tap()
    await expect(p.locator('.power')).toHaveText('Paused')
    const replay = JSON.parse(await download(p, 'Export trace JSON'))
    expect(replay.ledc).toEqual(original.ledc)
    expect(replay.signals).toEqual(original.signals)
  })
})
