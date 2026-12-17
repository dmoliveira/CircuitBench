import { expect, test, type Page } from '@playwright/test'

const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const projects = (p: Page) => p.getByTitle('Projects and examples').click()
const results = (p: Page) => p.getByRole('region', { name: 'Lab examples' })

test('the starter list follows the notebook, distinguishes both 04 faults and returns to the chosen one', async ({
  page: p,
}) => {
  await p.goto('./?lab=1#notebook')
  const pages = p.getByRole('navigation', { name: 'Lab lessons' }).getByRole('button')
  await expect(pages).toHaveCount(33)
  const titles = await pages.allInnerTexts()
  await button(p, 'Back to lab').click()
  await projects(p)
  const grid = results(p).locator('.exampleGrid button')
  await expect(grid).toHaveCount(34)
  const compact = (s: string) => s.replace(/\s+/g, '')
  const starters = (await grid.allInnerTexts()).map(compact)
  for (const [i, title] of titles.entries())
    expect(starters[i < 4 ? i : i + 1].startsWith(compact(title))).toBe(true)
  await expect(results(p).locator('[aria-current]')).toHaveAccessibleName('01 Button & LED')
  const search = p.getByLabel('Find a lab or starter')
  for (const [query, title] of [
    ['blank bench', '02 Hidden metal Blank bench'],
    ['uno analogue dial', '07 Analogue input Analogue dial'],
    ['GPIO0', '30 C3 ADC saturation ESP32-C3 · Teaching'],
    ['ledcWrite', '31 C3 LEDC dimmer ESP32-C3 · Teaching'],
    ['utf8 crlf', '32 C3 serial bytes ESP32-C3 · Teaching'],
    ['C3 MISO', '33 C3 SPI bit order ESP32-C3 · Teaching'],
    ['Uno MISO', '24 SPI shift register'],
    ['serial echo', '13 Echo a packet Serial echo'],
    ['I2C', '25 I²C thermometer'],
    ['lab 04 rev', '04 Find the fault Reversed LED'],
  ]) {
    await search.fill(query)
    await expect(grid).toHaveAccessibleName(title)
  }
  await search.fill('04')
  await expect(grid).toHaveCount(2)
  await button(p, '04 Find the fault Broken return').click()
  await expect(p.locator('.partCount')).toHaveText('3 parts · 3 wires')
  await projects(p)
  await button(p, '04 Find the fault Reversed LED').click()
  await expect(p.locator('.partCount')).toHaveText('3 parts · 4 wires')
  await p.getByTitle('Lab notebook').click()
  await expect(p.locator('.notebook article .eyebrow')).toContainText('Lab 04 · Find the fault')
  await button(p, 'Back to lab').click()
  await projects(p)
  await expect(results(p).locator('[aria-current]')).toHaveAccessibleName(
    '04 Find the fault Reversed LED',
  )
})

test('the Lab 16 link, notebook, Next and starter picker open the same teaching pins and sketch', async ({
  page: p,
}) => {
  const check = async () => {
    await expect(p).toHaveURL(/\?lab=16$/)
    await expect(p.getByTitle('Select board')).toHaveAccessibleName('ESP32-C3')
    await expect(button(p, 'Code')).toHaveAccessibleDescription('Editable teaching sketch')
    await expect(p.getByLabel('Channel 1', { exact: true })).toHaveValue('IO5')
    await expect(p.getByLabel('Channel 2', { exact: true })).toHaveValue('IO4')
  }
  await p.goto('./?lab=16')
  await check()
  await p.goto('./?lab=15')
  await p.getByTitle('Next lesson').click()
  await check()
  await p.getByTitle('Next lesson').click()
  await expect(p.locator('.footCode')).toHaveText('ColourMixer.hex')
  await p.getByTitle('Lab notebook').click()
  await p.getByRole('button', { name: /Board migration/ }).click()
  await button(p, 'Open lab').click()
  await check()
  await projects(p)
  await expect(results(p).locator('[aria-current]')).toHaveAccessibleName(/16 Board migration/)
  await button(p, '01 Button & LED').click()
  await expect(p.locator('.footCode')).toHaveText('ButtonLamp.hex')
  await projects(p)
  await p.getByLabel('Find a lab or starter').fill('C3')
  await button(p, '16 Board migration ESP32-C3 · Teaching').click()
  await check()
  const values = p.getByRole('group', { name: 'Live readings' }).locator('strong')
  await button(p, 'Run').click()
  await expect(values).toHaveText(['3.30 V', '0.00 V', '0.000 mA'])
  await p.keyboard.down('Space')
  await expect(values).toHaveText(['0.00 V', '3.27 V', '1.256 mA'])
  await p.keyboard.up('Space')
  await expect(values).toHaveText(['3.30 V', '0.00 V', '0.000 mA'])
})

test('short phone screens can find a fresh example after scrolling through saved work', async ({
  page: p,
}) => {
  await p.setViewportSize({ width: 320, height: 568 })
  await p.goto('./?lab=1')
  await p.getByTitle('Step 1 ms').click()
  await expect(p.locator('.saveState')).toHaveText('Saved locally')
  await projects(p)
  await button(p, 'Find a lab ↓').click()
  const search = p.getByLabel('Find a lab or starter')
  await expect(search).toBeFocused()
  await expect(search).toBeInViewport({ ratio: 1 })
  await search.fill('999')
  await expect(results(p)).toContainText('No match')
  await results(p).getByTitle('Clear search').click()
  await p.setViewportSize({ width: 568, height: 320 })
  await button(p, '29 Greenhouse dashboard').click()
  await expect(p.locator('.footCode')).toHaveText('Greenhouse.hex', { timeout: 15000 })
  await projects(p)
  await button(p, 'Find a lab ↓').click()
  await search.fill('02')
  await button(p, '02 Hidden metal Blank bench').click()
  await expect(p.locator('.lcd')).toHaveText('0.000 Ω')
})
