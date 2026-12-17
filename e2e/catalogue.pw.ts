import { expect, test } from '@playwright/test'
import { readFileSync } from 'node:fs'

test.describe('lesson discovery', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })

  test('a shared search opens a replay worksheet offline and reflects its local reading mark', async ({
    page,
    context,
  }) => {
    await page.goto('./notebook/?q=I2C')
    const cards = page.locator('article:visible')
    await expect(cards).toHaveCount(1)
    await expect(cards.getByRole('heading')).toHaveText('I²C thermometer')
    await page.waitForFunction(() => !!navigator.serviceWorker.controller)
    await context.setOffline(true)
    await page.getByLabel('Search lessons').fill('reversed LED')
    await expect(cards.getByRole('heading')).toHaveText('Find the fault')
    await page.getByLabel('Search lessons').fill('analogue dial')
    await expect(cards.getByRole('heading')).toHaveText(['Analogue input', 'C3 ADC saturation'])
    await page.getByLabel('Search lessons').fill('GPIO0 12-bit')
    await expect(cards.getByRole('heading')).toHaveText('C3 ADC saturation')
    await page.getByLabel('Search lessons').fill('IO4 PWM')
    await expect(cards.getByRole('heading')).toHaveText('C3 LEDC dimmer')
    await expect(cards.locator('.kit')).toHaveText('Resistor · LED')
    await page.getByLabel('Search lessons').fill('7-segment')
    await expect(cards.getByRole('heading')).toHaveText([
      'Seven-segment display',
      'Greenhouse dashboard',
    ])
    await page.getByLabel('Search lessons').fill('RGB LED')
    await page.getByLabel('Lesson level').selectOption('Beginner')
    await expect(cards.getByRole('heading')).toHaveText('RGB colour mixer')
    await expect(cards.locator('.kit')).toContainText('3 × Resistor')
    await page.getByLabel('Lesson level').selectOption('')
    await page.getByLabel('Search lessons').fill('')
    await page.getByLabel('With replays').check()
    await expect(cards.getByRole('heading')).toHaveText([
      'Find the fault',
      'Contact bounce',
      'Debounced button',
      'Serial latency',
      'Seven-segment display',
      'Polling vs interrupts',
      'Greenhouse dashboard',
    ])
    await page.getByLabel('Lesson level').selectOption('Advanced')
    await page.reload()
    await expect(cards.getByRole('heading')).toHaveText([
      'Serial latency',
      'Polling vs interrupts',
      'Greenhouse dashboard',
    ])
    await page.getByLabel('Search lessons').fill('interrupts')
    await expect(cards.getByRole('heading')).toHaveText('Polling vs interrupts')
    await cards.getByText('Explain the reading').tap()
    const chart = cards.locator('figure img')
    await chart.scrollIntoViewIfNeeded()
    await chart.evaluate((img: HTMLImageElement) => img.decode())
    await cards.getByRole('link', { name: '6 replays' }).tap()
    await expect(page.getByRole('button', { name: 'Replay 04 Alias' })).toBeVisible({ timeout: 15000 })
    await page.getByText('Explain the result').tap()
    const file = page.waitForEvent('download')
    await page.getByRole('link', { name: 'Download image' }).tap()
    expect(
      readFileSync(await (await file).path()).equals(readFileSync('docs/images/interrupts.webp')),
    ).toBe(true)
    await page.getByLabel('Lab notes').fill('Private prediction')
    await page.getByRole('checkbox', { name: 'Read by me' }).check()
    const next = context.waitForEvent('page')
    await page.getByRole('link', { name: 'Find a lesson' }).tap()
    const index = await next
    await index.getByLabel('Search lessons').fill('Lab 28')
    await expect(index.locator('article:visible')).toContainText('✓ Read by me')
    await expect(index.getByRole('status')).toContainText('1 marked as read on this device')
    await expect(index.locator('body')).not.toContainText('Private prediction')
    const share = index.url()
    await index.getByLabel('Unread only').check()
    await expect(index.getByRole('status')).toContainText('No matching labs')
    expect(index.url()).toBe(share)
    await page.getByRole('checkbox', { name: 'Read by me' }).uncheck()
    await expect(index.locator('article:visible h2')).toHaveText('Polling vs interrupts')
    await index.getByRole('button', { name: 'Clear filters' }).tap()
    await expect(index.getByLabel('Search lessons')).toHaveValue('')
    await expect(index.locator('article:visible').first().getByRole('heading')).toHaveText(
      'Button & LED',
    )
  })
})

test.describe('static lesson index', () => {
  test.use({ javaScriptEnabled: false })
  test('worksheets, explanations and measured examples work before scripts load', async ({ page }) => {
    await page.goto('./notebook/')
    await expect(page.getByRole('search')).toHaveCount(0)
    const encoder = page.getByRole('article', { name: 'Rotary encoder' })
    await encoder.getByText('Explain the reading').click()
    await expect(encoder.locator('figcaption')).toContainText('20 raw transitions')
    await expect(encoder.getByRole('link', { name: 'Worksheet' })).toHaveAttribute(
      'href',
      '../?lab=27#notebook',
    )
    await expect(encoder.getByRole('link', { name: 'Open simulation' })).toHaveAttribute(
      'href',
      '../?lab=27',
    )
  })
})
