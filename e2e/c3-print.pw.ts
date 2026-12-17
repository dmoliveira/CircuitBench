import { expect, test, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { strFromU8, unzipSync } from 'fflate'
import reference from '../evidence/c3-print.json' with { type: 'json' }

const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const guide = (p: Page) => p.getByRole('region', { name: 'Serial byte experiment' })
const step = (p: Page) => guide(p).getByRole('button', { name: 'Step 1 ms' })
const list = (p: Page) => p.getByRole('listbox', { name: 'Teaching print events' })
async function download(p: Page, title: string) {
  const saved = p.waitForEvent('download')
  await p.getByTitle(title, { exact: true }).click()
  return readFileSync(await (await saved).path(), 'utf8')
}

test('the byte guide links both lines to the exact UTF-8 event, notes and a paired result', async ({
  page: p,
}) => {
  await p.goto('./?lab=32')
  await expect(p.getByTitle('Select board')).toHaveAccessibleName('ESP32-C3')
  await expect(p.getByTitle('Serial monitor')).toHaveAttribute('aria-pressed', 'true')
  await expect(p.getByLabel('Serial input')).toHaveCount(0)
  await expect(button(p, 'Log line')).toBeDisabled()
  await step(p).press('Space')
  await expect(guide(p)).toContainText('Identical bytes')
  expect(await p.getByLabel('Serial output').textContent()).toBe('é💡\r\né💡\r\n')
  await expect(guide(p)).toContainText('Ticks 160 → 9760 · Δ 9600')
  await button(p, 'Log line').press('Enter')
  await p.getByRole('button', { name: /Inspect byte 3 · 0xf0/ }).press('Enter')
  await expect(list(p)).toBeFocused()
  await expect(p.locator('.printByte')).toContainText('U+1F4A1')
  await expect(p.locator('.printByte')).toContainText('byte 1/4')
  await p.keyboard.press('ArrowDown')
  await expect(list(p).getByRole('option', { selected: true })).toHaveAccessibleName(
    /Byte 4, 0.21 ms, hex 9f, decimal 159, —, delta 0 µs/,
  )
  await expect(p.locator('.printByte [aria-current=true]')).toHaveText('9f')
  await p.getByRole('button', { name: /Latest.*8 bytes/ }).click()
  await expect(guide(p)).toContainText('Ticks 12960 → 12960 · Δ 0')
  await button(p, 'Log line').click()
  await p.setViewportSize({ width: 1024, height: 720 })
  await p.getByTitle('Expand instruments').click()
  const cr = p.getByRole('button', { name: /Inspect byte 15 · 0x0d/ })
  await expect(cr).toBeInViewport({ ratio: 1 })
  await cr.press('Space')
  await expect(p.locator('.printByte')).toContainText('CR U+000D')
  await expect(p.locator('.uartFrame')).toHaveCount(0)
  await p.getByTitle('Lab notebook').click()
  await expect(p.getByLabel('Lab notes')).toHaveValue(
    /#1–8 · 8 bytes · 3 calls.*Δ 9600 ticks[\s\S]*#9–16 · 8 bytes · 1 call.*Δ 0 ticks/,
  )
  await button(p, 'One-page result').click()
  await button(p, 'Capture both lines').click()
  await p.getByLabel('My prediction').fill('Both should have eight bytes.')
  await p.getByLabel('My explanation').fill('The last line uses one teaching event.')
  await button(p, 'Preview result').click()
  const readings = p.locator('.resultPaper .resultReading')
  await expect(readings.first()).toContainText('Teaching tick 9760')
  await expect(readings.last()).toContainText('Teaching tick 12960')
  await expect(readings.first()).toContainText('c3 a9 f0 9f 92 a1 0d 0a')
  await p.reload()
  await p.getByTitle('Lab notebook').click()
  await button(p, 'One-page result').click()
  await expect(p.locator('.resultEditor .resultValue')).toHaveText([
    '8 bytes · 3 calls',
    '8 bytes · 1 call',
  ])
})

test('the editor validates raw writes and the monitor reproduces compiled PrintC3 through reset', async ({
  page: p,
}) => {
  await p.goto('./?lab=32')
  await button(p, 'Code').click()
  const edit = async (source: string) => {
    await p.getByLabel('Sketch source', { exact: true }).click()
    await p.keyboard.press('ControlOrMeta+a')
    await p.keyboard.insertText(source)
    await button(p, 'Apply teaching sketch').click()
  }
  const source = readFileSync('fixtures/firmware/PrintC3/PrintC3.ino', 'utf8')
  await edit(source.replace('write(255)', 'write(256)'))
  await expect(p.getByRole('alert')).toContainText(/Line 16.*0 to 255/)
  await expect(step(p)).toBeDisabled()
  await edit(source)
  await button(p, 'Bench').click()
  for (let i = 1; i <= 6; i++) {
    await step(p).click()
    await expect(p.locator('.timer')).toHaveText(`00.00${i} s`)
  }
  const trace = JSON.parse(await download(p, 'Export trace JSON'))
  expect(trace.sourceSha256).toBe(reference.sourceSha256)
  expect(trace.serialMeta).toEqual({
    source: 'teaching print',
    model: 'Print-1',
    timeUnit: 'teaching tick',
    dropped: 0,
    formats: [],
  })
  expect(trace.serial.map((e: { byte: number }) => e.byte.toString(16).padStart(2, '0')).join(' ')).toBe(
    reference.hex,
  )
  await button(p, 'Hex').click()
  await expect(p.getByLabel('Serial output')).toHaveText(reference.hex)
  await expect(guide(p)).toContainText('Non-UTF-8 + CRLF')
  await p.getByRole('button', { name: /0xff · Raw/ }).click()
  await expect(p.locator('.printByte')).toContainText('no complete UTF-8')
  await list(p).press('ArrowDown')
  await expect(p.locator('.printByte')).toContainText('é U+00E9')
  await p.getByRole('button', { name: /Latest.*10 bytes/ }).click()
  await button(p, 'Next bytes').click()
  await expect(guide(p)).toContainText('#64–65')
  await button(p, 'Previous bytes').click()
  await p.getByTitle('Reset and power off').click()
  await expect(button(p, 'Log line')).toBeDisabled()
  await expect(p.getByTitle('Export serial CSV')).toBeDisabled()
  await step(p).click()
  await expect(p.getByLabel('Serial output')).toHaveText('CB32:BEGIN')
})

test('a clipped print selection expires and the guide still points to absolute byte numbers', async ({
  page: p,
}) => {
  await p.goto('./?lab=32')
  await p.getByLabel('Simulation speed').selectOption('2')
  await step(p).click()
  await p.getByRole('button', { name: /Inspect byte 4 · 0x9f/ }).click()
  await button(p, 'Run').click()
  await expect(p.locator('.serialGap')).toContainText('selection expired', { timeout: 15000 })
  await button(p, 'Pause').click()
  await expect(p.locator('.power')).toHaveText('Paused')
  await expect(p.locator('.printByte')).toHaveCount(0)
  await expect(button(p, 'Log reading')).toBeDisabled()
  await expect(button(p, 'Mark selected byte on scope')).toBeDisabled()
  const trace = JSON.parse(await download(p, 'Export trace JSON'))
  const lost = trace.serialMeta.dropped
  expect(lost).toBeGreaterThanOrEqual(1024)
  const total = lost + trace.serial.length
  // The starter emits eight bytes per complete line; the last may be partial.
  const last = total - (total % 8)
  await p.getByRole('button', { name: /Latest.*8 bytes/ }).click()
  await p.getByRole('button', { name: `Inspect byte ${last - 4} · 0x9f · 💡 2/4` }).click()
  const event = trace.serial[last - 5 - lost]
  await expect(p.locator('.printByte')).toContainText(`#${last - 4} · tick ${event.cycle}`)
  await expect(list(p).getByRole('option', { selected: true })).toBeInViewport()
  await expect(p.locator('.serialGap')).not.toContainText('selection expired')
  await p.getByTitle('Follow latest byte').click()
  await expect(p.locator('.printByte')).toContainText(`#${total} · tick ${trace.serial.at(-1).cycle}`)
  const csv = await download(p, 'Export serial CSV')
  expect(csv.split('\r\n')[1]).toMatch(new RegExp(`^${lost + 1},\\d+,[\\d.]+,,195,0xc3$`))
})

test.describe('offline C3 serial', () => {
  test.use({ hasTouch: true, viewport: { width: 320, height: 568 } })
  test('find the print lesson on a phone, compare endings and replay the same bytes offline', async ({
    page: p,
    context,
  }) => {
    await p.goto('./notebook/?q=C3%20UTF-8')
    await p.waitForFunction(() => !!navigator.serviceWorker.controller)
    await context.setOffline(true)
    const card = p.locator('article:visible')
    await expect(card.getByRole('heading')).toHaveText('C3 serial bytes')
    await expect(card.locator('.kit')).toHaveText('ESP32-C3 · Teaching · Serial monitor')
    await card.getByRole('link', { name: 'Open simulation' }).tap()
    await expect(p).toHaveURL(/\?lab=32$/)
    await button(p, 'Code').tap()
    await button(p, 'C3 examples').tap()
    await button(p, 'Line endings').tap()
    await button(p, 'Apply example').tap()
    await button(p, 'Bench').tap()
    await button(p, 'Byte guide').tap()
    await step(p).tap()
    await expect(guide(p)).toContainText('Same message, different endings')
    await expect(guide(p)).toContainText('1 code point + LF')
    await p.getByRole('button', { name: /Latest.*5 bytes/ }).tap()
    await expect(guide(p)).toContainText('1 code point + CRLF')
    await p.getByRole('button', { name: /Inspect byte 8 · 0x0d/ }).tap()
    await expect(p.locator('.printByte')).toContainText('#8 · tick 6560')
    await button(p, 'Byte guide').tap()
    await expect(guide(p)).toContainText('1 code point + CRLF')
    await p.setViewportSize({ width: 568, height: 320 })
    await expect(button(p, 'Log line')).toBeInViewport({ ratio: 1 })
    await p.getByRole('button', { name: /Inspect byte 7 · 0xaf/ }).tap()
    await expect(p.locator('.printByte')).toContainText('灯 U+706F')
    const csv = await download(p, 'Export serial CSV')
    expect(csv).toContain('4,4960,0.31,300,10,0x0a')
    await p.getByTitle('Projects and examples').tap()
    const file = p.waitForEvent('download')
    await button(p, 'Export .cbench').tap()
    const files = unzipSync(readFileSync(await (await file).path()))
    expect(JSON.parse(strFromU8(files['part-lock.json'])).execution.print).toBe('Print-1')
    await p.reload()
    await p.getByTitle('Projects and examples').tap()
    await p.getByText('Replay details', { exact: true }).tap()
    await expect(p.getByRole('region', { name: 'Replay details' })).toContainText('Print-1')
    await p.getByRole('button', { name: /Replay from reset/ }).tap()
    await expect(p.locator('.power')).toHaveText('Paused')
    await expect(p.getByLabel('Serial output')).toBeInViewport()
    await expect(p.getByLabel('Serial output')).toHaveText('灯 灯')
    expect(await download(p, 'Export serial CSV')).toBe(csv)
  })
})
