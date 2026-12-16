import { expect, test, type Page } from '@playwright/test'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { lessonSource } from '../packages/board-c3'

const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const card = (p: Page, id: string) => p.getByRole('region', { name: `Measurement ${id}` })
const result = async (p: Page) => {
  await p.getByTitle('Lab notebook').click()
  await button(p, 'One-page result').click()
  await expect(p.getByLabel('My prediction')).toBeVisible()
}

test('a tab keeps two actual press responses across a wiring change, Undo and reload', async ({
  page: p,
}) => {
  await p.goto('./?lab=1')
  await result(p)
  const prediction = 'A missing jumper will stop the LED current, even with D8 high.'
  await p.getByLabel('My prediction').fill(prediction)
  await button(p, 'Back to lab').click()
  const press = async (label: string, value: string) => {
    await button(p, 'Run').click()
    await expect(p.locator('.power')).toHaveText('Running')
    await p.keyboard.down('Space')
    await expect(p.locator('.pressEvidence')).toContainText(value)
    await p.keyboard.up('Space')
    await expect(p.locator('.pressEvidence')).toContainText('released')
    await button(p, 'Pause').click()
    await expect(p.locator('.power')).toHaveText('Paused')
    const tick = (await p.locator('.pressEvidence').innerText()).match(/Tick \d+/)![0]
    await result(p)
    await expect(p.getByLabel('Measurement source')).toHaveValue('Last press · LED1')
    await button(p, `Capture ${label}`).click()
    await expect(card(p, label)).toContainText(tick)
    await expect(card(p, label)).toContainText(value)
    const hex = readFileSync('fixtures/firmware/ButtonLamp.hex')
    await expect(card(p, label).locator('code').first()).toHaveAttribute(
      'title',
      createHash('sha256').update(hex).digest('hex'),
    )
    return card(p, label).locator('code').last().getAttribute('title')
  }
  const intact = await press('A', '2.899 mA')
  await expect(card(p, 'A')).toContainText('D8 4.928 V')
  await button(p, 'Back to lab').click()
  await button(p, 'Schematic').click()
  await p.getByRole('button', { name: /W2 · GND/ }).click()
  await button(p, 'Disconnect wire').click()
  await result(p)
  await expect(p.locator('.resultCapture')).not.toContainText('Last press')
  await expect(p.locator('.resultEditor')).toContainText('Captured on a different revision')
  await button(p, 'Back to lab').click()
  const open = await press('B', '0.000 mA')
  expect(open).not.toBe(intact)
  await expect(card(p, 'B')).toContainText('D8 5.000 V')
  await button(p, 'Back to lab').click()
  await button(p, 'Undo').click()
  await expect(p.locator('.saveState')).toHaveText('Saved locally')
  await p.reload()
  await result(p)
  await expect(p.getByLabel('My prediction')).toHaveValue(prediction)
  await expect(card(p, 'B').locator('..')).toContainText('Captured on a different revision')
  await expect(card(p, 'A').locator('..')).not.toContainText('different revision')
  await p.getByLabel('My explanation').fill('The output still switched, but there was no return path.')
  await button(p, 'Preview result').click()
  await expect(card(p, 'A')).toContainText('2.899 mA')
  await expect(card(p, 'B')).toContainText('0.000 mA')
  await button(p, 'Edit result').click()
  await button(p, 'Clear draft').click()
  await button(p, 'Clear this result').click()
  await expect(p.getByLabel('My prediction')).toHaveValue('')
  await button(p, 'Undo removal').click()
  await expect(card(p, 'B')).toContainText('0.000 mA')
})

test('a phone can export only the chosen evidence offline with all browser storage denied', async ({
  page: p,
  context,
}) => {
  await p.setViewportSize({ width: 320, height: 568 })
  await p.addInitScript(() => {
    for (const name of ['indexedDB', 'localStorage', 'sessionStorage'])
      Object.defineProperty(window, name, {
        get() {
          throw new DOMException('Disabled', 'SecurityError')
        },
      })
  })
  await p.goto('./?lab=2#notebook')
  await p.waitForFunction(() => !!navigator.serviceWorker.controller)
  await context.setOffline(true)
  await p.getByLabel('Lab notes').fill('Private bench notes')
  await p.getByRole('checkbox', { name: 'Read by me' }).check()
  await button(p, 'One-page result').click()
  await expect(p.locator('.resultEditor')).toContainText('Temporary draft')
  await expect(button(p, 'Preview result')).toBeDisabled()
  const prediction = 'R < 1 Ω on one clip. <script>window.unwanted = 1</script>'
  await p.getByLabel('My prediction').fill(prediction)
  await button(p, 'Capture A').click()
  await button(p, 'Back to lab').click()
  await p.getByLabel('Negative probe').selectOption('f10')
  await result(p)
  await button(p, 'Capture B').click()
  await expect(card(p, 'B')).toContainText('a10 ↔ f10')
  await expect(card(p, 'B')).toContainText('Open')
  await expect(card(p, 'A')).toContainText('0.000 Ω')
  await p.getByLabel('My explanation').fill('The trench separates two strips.')
  await button(p, 'Preview result').click()
  await expect(button(p, 'Download HTML')).toBeInViewport()
  const pending = p.waitForEvent('download')
  await button(p, 'Download HTML').click()
  const file = await pending
  expect(file.suggestedFilename()).toBe('CircuitBench-Lab-02-result.html')
  const html = readFileSync(await file.path(), 'utf8')
  expect(html).not.toMatch(/Private bench notes|Read by me|<script|Sketch\.ino|<textarea|<button/i)
  const q = await context.newPage()
  const requests: string[] = []
  q.on('request', (req) => requests.push(req.url()))
  await q.setContent(html)
  await expect(q.locator('article')).toContainText(prediction)
  await expect(q.locator('article')).toContainText('The trench separates two strips.')
  await expect(q.locator('.resultValue')).toHaveText(['0.000 Ω', 'Open'])
  await expect(q.locator('article svg')).toHaveCount(2)
  expect(requests).toEqual([])
  for (const page of [p, q]) {
    const pdf = await page.pdf({ format: 'Letter' })
    expect(pdf.toString('latin1').match(/\/Type\s*\/Page\b/g)).toHaveLength(1)
  }
})

test('a change after hold blocks the previous ADC code until a new conversion is ready', async ({
  page: p,
}) => {
  await p.goto('./?lab=7')
  await p.getByTitle('Step 1 ms').click()
  await expect(p.locator('.power')).toHaveText('Paused')
  await result(p)
  await button(p, 'Capture A').click()
  await expect(card(p, 'A')).toContainText('2.500000 V → 512')
  await button(p, 'Back to lab').click()
  await p.locator('circle[data-id=RV1]').click()
  await p.getByLabel('Wiper', { exact: true }).fill('75')
  await expect(p.locator('.readouts')).toContainText('3.75')
  await result(p)
  await expect(button(p, 'Capture B')).toBeDisabled()
  await expect(p.locator('.resultCapture')).toContainText('Run until A0 samples')
  await button(p, 'Back to lab').click()
  await button(p, 'Run').click()
  await p.getByTitle('ADC samples').click()
  await expect(p.locator('.adcResult')).toContainText('768')
  await button(p, 'Pause').click()
  await result(p)
  await button(p, 'Capture B').click()
  await expect(card(p, 'B')).toContainText('3.750000 V → 768')
  await expect(card(p, 'B')).toContainText('RV1 75%')
  await expect(card(p, 'A')).toContainText('RV1 50%')
  expect(await card(p, 'A').locator('code').allTextContents()).toEqual(
    await card(p, 'B').locator('code').allTextContents(),
  )
})

test('the C3 report uses the applied text digest and rejects an edited source', async ({ page: p }) => {
  await p.goto('./?lab=16')
  await button(p, 'Run').click()
  await expect(p.locator('.power')).toHaveText('Running')
  await p.keyboard.down('Space')
  await expect(button(p, 'Hold SW1')).toContainText('1.256 mA')
  await p.keyboard.up('Space')
  await button(p, 'Pause').click()
  await result(p)
  await button(p, 'Capture A').click()
  const a = card(p, 'A')
  await expect(a).toContainText('IO4 3.269 V')
  await expect(a).toContainText('Teaching tick')
  await expect(a).toContainText('ESP32-C3')
  await expect(a.locator('code').first()).toHaveAttribute(
    'title',
    createHash('sha256').update(lessonSource).digest('hex'),
  )
  await button(p, 'Back to lab').click()
  await button(p, 'Code').click()
  await p.getByLabel('Sketch source', { exact: true }).click()
  await p.keyboard.press('ControlOrMeta+a')
  await p.keyboard.insertText('// draft')
  await result(p)
  await expect(p.locator('.resultCapture')).toContainText('Review the edited sketch')
  await expect(button(p, 'Capture B')).toHaveCount(0)
  await expect(a).toContainText('1.256 mA')
})
