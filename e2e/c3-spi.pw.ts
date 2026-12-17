import { expect, test, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { strFromU8, unzipSync } from 'fflate'

const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const guide = (p: Page) => p.getByRole('region', { name: 'SPI wire experiment' })
const step = (p: Page) => guide(p).getByRole('button', { name: /^Step / })
const sketch = (p: Page) => guide(p).getByRole('button', { name: /first · sketch/ })
async function download(p: Page, title: string) {
  const file = p.waitForEvent('download')
  await p.getByTitle(title, { exact: true }).click()
  return readFileSync(await (await file).path(), 'utf8')
}

test('one C3 selection links both bit orders, the raw sketch bytes, a logic cursor and a result', async ({
  page: p,
}) => {
  await p.goto('./?lab=33')
  await expect(p.getByTitle('Select board')).toHaveAccessibleName('ESP32-C3')
  for (const [probe, pin] of [
    ['SCK', 'IO4'],
    ['CS', 'IO7'],
    ['MOSI', 'IO6'],
    ['MISO', 'IO5'],
  ])
    await expect(p.getByLabel(`SPI ${probe}`, { exact: true })).toHaveValue(pin)
  await expect(button(p, 'Log both')).toBeDisabled()
  await step(p).press('Space')
  await expect(guide(p)).toContainText('100 kHz · 160 ticks/bit')
  const trace = JSON.parse(await download(p, 'Export trace JSON'))
  expect(trace.serial).toEqual([
    { cycle: 2240, byte: 150 },
    { cycle: 5120, byte: 166 },
    { cycle: 8000, byte: 61 },
  ])
  const csv = (await download(p, 'Export SPI CSV')).trim().split('\r\n')
  expect(csv).toHaveLength(25)
  expect(csv[1]).toBe('800,9600,0,MSB,low,IO4,IO7,IO6,IO5,1,7,1040,1,1,A6,96,ok')
  await button(p, 'Log both').press('Enter')
  await guide(p)
    .getByRole('button', { name: /LSB first · reversed/ })
    .press('Enter')
  await expect(button(p, 'SPI byte 1: MOSI 65, MISO 69')).toHaveAttribute('aria-pressed', 'true')
  const reversed = (await download(p, 'Export SPI CSV')).trim().split('\r\n')
  expect(reversed[1]).toBe('800,9600,0,LSB,low,IO4,IO7,IO6,IO5,1,0,1040,1,1,65,69,ok')
  const bits = (rows: string[]) => rows.slice(1).map((row) => row.split(',').slice(11, 14))
  expect(bits(reversed)).toEqual(bits(csv))
  await button(p, 'Other edge').click()
  await expect(p.locator('.spiStatus')).toContainText('Check CPHA')
  await button(p, 'Serial hex').click()
  await expect(p.getByLabel('Serial output')).toHaveText('96 a6 3d')
  await p.setViewportSize({ width: 1024, height: 720 })
  await p.getByTitle('Expand instruments').click()
  await sketch(p).click()
  await expect(button(p, 'Serial hex')).toBeInViewport({ ratio: 1 })
  await button(p, 'SPI bit 4: MOSI 0, MISO 1').click()
  await button(p, 'Show on logic').click()
  await expect(p.locator('.cursor strong')).toHaveAttribute('title', 'A: 1520 ticks')
  await expect(p.locator('.cursor')).toContainText('IO4 1')
  await p.getByTitle('Lab notebook').click()
  await expect(p.getByLabel('Lab notes')).toHaveValue(
    /MISO 96 A6 3D.*CS low at 800.*9600\n.*MISO 69 65 BC.*CS low at 800.*9600/,
  )
  await button(p, 'One-page result').click()
  await button(p, 'Capture both orders').click()
  await p.getByLabel('My prediction').fill('The same bits can have two different weights.')
  await p.getByLabel('My explanation').fill('Reversing the order leaves the edges alone.')
  await button(p, 'Preview result').click()
  const items = p.locator('.resultPaper .resultReading')
  await expect(items.locator('.resultValue')).toHaveText(['MISO 96 A6 3D', 'MISO 69 65 BC'])
  for (const item of await items.all()) {
    await expect(item).toContainText('Teaching tick 9600')
    await expect(item).toContainText(trace.sourceSha256.slice(0, 12))
  }
  await p.reload()
  await p.getByTitle('Lab notebook').click()
  await button(p, 'One-page result').click()
  await expect(p.locator('.resultEditor .resultValue')).toHaveText(['MISO 96 A6 3D', 'MISO 69 65 BC'])
})

test('an open C3 return distinguishes floating IO5 from U1 and from held sketch data until repair', async ({
  page: p,
}) => {
  await p.goto('./?lab=33')
  await button(p, 'Schematic').click()
  await p.getByRole('button', { name: /W4 · IO5/ }).click()
  await button(p, 'Disconnect wire').click()
  await button(p, 'Lab guide').click()
  await step(p).click()
  await expect(guide(p)).toContainText('MISO is disconnected')
  await expect(button(p, 'Log both')).toBeDisabled()
  await button(p, 'IO5 ?? ?? ??').click()
  await expect(button(p, 'SPI byte 1: MOSI A6, MISO ??')).toBeVisible()
  await expect(p.locator('.spiStatus')).toContainText('Floating')
  await button(p, 'e18 96 A6 3D').click()
  await expect(p.getByLabel('SPI MISO')).toHaveValue('e18')
  await expect(button(p, 'SPI byte 2: MOSI 3D, MISO A6')).toBeVisible()
  await button(p, 'Serial hex').click()
  await expect(p.getByLabel('Serial output')).toHaveText('00 00 00')
  const open = JSON.parse(await download(p, 'Export trace JSON'))
  expect(open.spi.last).toMatchObject({ heldMask: 255, rx: 0 })
  await p.getByTitle('Lab notebook').click()
  await button(p, 'One-page result').click()
  await expect(button(p, 'Capture both orders')).toHaveCount(0)
  await expect(p.locator('.resultCapture')).toContainText('MISO is disconnected')
  await expect(button(p, 'Capture A')).toBeDisabled()
  await button(p, 'Back to lab').click()
  await p.getByTitle('Undo').click()
  await expect(guide(p)).toContainText('after the change')
  await step(p).click()
  await expect(sketch(p)).toContainText('96 A6 3D')
  await sketch(p).click()
  await expect(p.getByLabel('SPI MISO')).toHaveValue('IO5')
  await button(p, 'Serial hex').click()
  await expect(p.getByLabel('Serial output')).toHaveText('00 00 00 96 a6 3d')
})

test('the LSB sketch reverses just the preload, and an invalid clock blocks new measurements', async ({
  page: p,
}) => {
  await p.goto('./?lab=33')
  await button(p, 'Code').click()
  await button(p, 'C3 examples').click()
  await button(p, 'LSB first').click()
  const source = await p.getByLabel('LSB first source').innerText()
  await button(p, 'Apply example').click()
  await step(p).click()
  await expect(sketch(p)).toContainText('MISO 69 A6 3D')
  await sketch(p).click()
  await expect(button(p, 'SPI byte 1: MOSI A6, MISO 69')).toBeVisible()
  await button(p, 'Serial hex').click()
  await expect(p.getByLabel('Serial output')).toHaveText('69 a6 3d')
  await p.getByLabel('Sketch source', { exact: true }).click()
  await p.keyboard.press('ControlOrMeta+a')
  await p.keyboard.insertText(source.replace('100000', '123456'))
  await button(p, 'Apply teaching sketch').click()
  await expect(p.getByRole('alert')).toContainText('50000, 100000, 200000 Hz')
  await expect(step(p)).toBeDisabled()
  await expect(button(p, 'Log both')).toBeDisabled()
})

test.describe('offline C3 SPI', () => {
  test.use({ hasTouch: true, viewport: { width: 320, height: 568 } })
  test('a phone repairs a mode mismatch and replays the switch changes at the same tick', async ({
    page: p,
    context,
  }) => {
    await p.goto('./notebook/?q=C3%20MISO')
    const card = p.locator('article:visible')
    await expect(card.getByRole('heading')).toHaveText('C3 SPI bit order')
    await p.waitForFunction(() => !!navigator.serviceWorker.controller)
    await context.setOffline(true)
    await card.getByRole('link', { name: 'Open simulation' }).tap()
    await button(p, 'Code').tap()
    await button(p, 'C3 examples').tap()
    await button(p, 'Mode 3').tap()
    await button(p, 'Apply example').tap()
    await button(p, 'Bench').tap()
    await button(p, 'SPI guide').tap()
    await step(p).tap()
    await expect(guide(p)).toContainText('Close both switches')
    await expect(button(p, 'IO5 FF FF FF')).toBeVisible()
    await expect(button(p, 'Log both')).toBeDisabled()
    for (const name of ['DS1.1', 'DS1.2']) await p.locator('.guide').getByRole('switch', { name }).tap()
    await expect(guide(p)).toContainText('after the change')
    await step(p).tap()
    await expect(guide(p)).toContainText('Mode 3 · rising · 200 kHz · 80 ticks/bit')
    await p.setViewportSize({ width: 568, height: 320 })
    await expect(button(p, 'Serial hex')).toBeInViewport({ ratio: 1 })
    await sketch(p).tap()
    await expect(p.getByLabel('SPI mode')).toHaveValue('3')
    await expect(p.getByLabel('SPI transfer')).toHaveValue('168160')
    await expect(button(p, 'SPI byte 1: MOSI A6, MISO 96')).toBeInViewport()
    const wave = p.getByRole('img', { name: /Measured SPI signals/ })
    await expect(wave).toHaveAccessibleName(/24 samples/)
    await button(p, 'Zoom byte').tap()
    await button(p, 'SPI byte 2: MOSI 3D, MISO A6').tap()
    await expect(wave).toHaveAccessibleName(/byte 2 of 3, 8 samples/)
    const width = await wave.evaluate((el) => el.getBoundingClientRect().width)
    // The blank margins belong to the nearest sample in byte 2, never to
    // a neighbour across a teaching serial wait.
    for (const [x, tick] of [
      [width - 2, 171200],
      [2, 170640],
    ]) {
      await wave.tap({ position: { x, y: 12 } })
      await expect(p.locator('.spiStamp')).toContainText(`Tick ${tick}`)
    }
    await button(p, 'All bytes').tap()
    await expect(wave).toHaveAccessibleName(/24 samples/)
    await expect(p.locator('.spiStamp')).toContainText('Tick 170640')
    const original = await download(p, 'Export trace JSON')
    await p.getByTitle('Projects and examples').tap()
    const saved = p.waitForEvent('download')
    await button(p, 'Export .cbench').tap()
    const files = unzipSync(readFileSync(await (await saved).path()))
    const lock = JSON.parse(strFromU8(files['part-lock.json']))
    expect(lock.execution).toMatchObject({ spi: 'SPI-1', print: 'Print-1' })
    expect(lock.image).toBe(JSON.parse(original).sourceSha256)
    await p.reload()
    await p.getByTitle('Projects and examples').tap()
    await p.getByText('Replay details', { exact: true }).tap()
    await expect(p.getByRole('region', { name: 'Replay details' })).toContainText('SPI-1')
    await p.getByRole('button', { name: /Replay from reset/ }).tap()
    await expect(p.locator('.power')).toHaveText('Paused')
    await expect(p.getByLabel('SPI mode')).toBeInViewport()
    expect(await download(p, 'Export trace JSON')).toBe(original)
    await button(p, 'SPI guide').tap()
    await button(p, 'Serial hex').tap()
    await expect(p.getByLabel('Serial output')).toHaveText('ff ff ff 96 a6 3d')
  })
})
