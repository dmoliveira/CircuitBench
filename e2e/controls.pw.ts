import { expect, test } from '@playwright/test'

test('a queued wiper change cannot log an earlier sample or replace the selected history', async ({
  page: p,
}) => {
  // Delay one real input. The worker continues to publish valid frames for
  // 25% while the learner's newer 75% request is still in transit.
  await p.addInitScript(() => {
    const send = Worker.prototype.postMessage
    Worker.prototype.postMessage = function (data) {
      if (data.type === 'set' && data.id === 'RV1' && data.value === 75)
        window.addEventListener('release-input', () => send.call(this, data), { once: true })
      else Reflect.apply(send, this, arguments)
    }
  })
  await p.goto('./?lab=7')
  const button = (name: string) => p.getByRole('button', { name, exact: true })
  const log = button('Log sample')
  const guide = p.locator('.sampleReadout')
  await expect(log).toBeDisabled()
  await p.getByTitle('Step 1 ms').click()
  await expect(guide).toContainText('→ 512')
  await button('See bits').click()
  await expect(p.locator('.adcResult')).toContainText('2.500000 V')
  await button('Set 25 %').press('Space')
  await expect(guide).toContainText('1.250000 V')
  await expect(guide).toContainText('Run for a new A0 sample')
  await expect(log).toBeDisabled()
  await expect(p.locator('.adcHistory')).toContainText('Before last change')
  await button('Set 75 %').click()
  await button('Run').click()
  await expect(p.locator('.adcResult')).toContainText('1.250000 V')
  await expect(guide).toContainText('Updating')
  await expect(log).toBeDisabled()
  await p.getByTitle('Lab notebook').click()
  await button('One-page result').click()
  await expect(p.locator('.resultCapture')).toContainText('Waiting for the updated bench')
  await expect(button('Capture A')).toHaveCount(0)
  await button('Back to lab').click()
  await p.evaluate(() => window.dispatchEvent(new Event('release-input')))
  await expect(guide).toContainText('→ 768')
  await button('Pause').click()
  await expect(p.locator('.power')).toHaveText('Paused')
  await p.getByLabel('ADC sample number').press('Home')
  await expect(p.locator('.adcResult')).toContainText('2.500000 V')
  await log.click()
  await expect(p.locator('.adcHistory')).toContainText('Before last change')
  await button('See bits').click()
  await expect(p.locator('.adcResult')).toContainText('3.750000 V')
  await expect(p.locator('.adcHistory')).not.toContainText('Before last change')
  await p.getByTitle('Lab notebook').click()
  const notes = await p.getByLabel('Lab notes').inputValue()
  expect(notes).toMatch(/^RV1 75% · .*ADC A0 · 3\.750000 V → 768 .*hold tick \d+\n$/)
})

test('turn RV1 live, observe real ADC output and cancel a second turn without lifting the part', async ({
  page: p,
}) => {
  await p.goto('./?lab=7')
  await p.locator('.run').click()
  const face = p.getByRole('slider', { name: 'RV1 Wiper on bench' })
  await expect(p.locator('.readouts')).toContainText('2.50')
  const box = (await face.boundingBox())!
  const x = box.x + box.width / 2,
    y = box.y + box.height / 2
  await p.mouse.move(x, y)
  await p.mouse.down()
  await p.mouse.move(x + 50, y, { steps: 5 })
  await expect(p.locator('.controlReadout')).toContainText('3.750 V')
  await p.mouse.up()
  await expect(face).toHaveAttribute('aria-valuenow', '75')
  await p.getByText('Serial monitor', { exact: true }).click()
  await expect(p.locator('.terminal pre')).toContainText('768')
  await p.mouse.move(x, y)
  await p.mouse.down()
  await p.mouse.move(x, y + 65, { steps: 3 })
  await expect(face).toHaveAttribute('aria-valuenow', '43')
  await p.keyboard.press('Escape')
  await p.mouse.up()
  await expect(face).toHaveAttribute('aria-valuenow', '75')
  await expect(p.locator('.readouts')).toContainText('3.75')
  await face.press('ArrowDown')
  await expect(p.locator('.readouts')).toContainText('3.70')
  await expect(p.getByTitle('Undo')).toBeDisabled()
  const after = (await face.boundingBox())!
  expect(after.x + after.width / 2).toBeCloseTo(x, 2)
  expect(after.y + after.height / 2).toBeCloseTo(y, 2)
  await expect(p.locator('.power')).toHaveText('Running')
})

test.describe('touch controls', () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } })
  test('phone playback settings control a live clock and keep paused steps independent of speed', async ({
    page,
  }) => {
    await page.goto('./?lab=30')
    const open = page.getByTitle('Lab settings')
    const panel = page.getByRole('dialog', { name: 'Lab settings' })
    const speed = panel.getByLabel('Simulation speed')
    const time = panel.getByRole('timer')
    const actual = panel.locator('dd').last()
    const toolbar = page.locator('.transport select')
    await expect(toolbar).toBeHidden()
    await open.tap()
    await expect(actual).toHaveText('Power off')
    await speed.selectOption('2')
    await panel.getByTitle('Close').tap()
    await page.getByTitle('Step 1 ms').tap()
    await expect(page.locator('.power')).toHaveText('Paused')
    await open.tap()
    await expect(time).toHaveText('0.001 s')
    await expect(time).toHaveAttribute('title', '16000 ticks')
    await expect(actual).toHaveText('Paused')
    await page.keyboard.press('Escape')
    await page.getByRole('button', { name: 'Run', exact: true }).tap()
    await open.tap()
    await expect(speed).toHaveValue('2')
    await speed.selectOption('0.01')
    await expect(actual).toHaveText('0.01×')
    await expect(time).not.toHaveText('0.001 s')
    await page.setViewportSize({ width: 568, height: 320 })
    await expect(speed).toBeInViewport({ ratio: 1 })
    await expect(actual).toBeInViewport({ ratio: 1 })
    await panel.getByTitle('Close').tap()
    await expect(toolbar).toHaveValue('0.01')
    await page.getByRole('button', { name: 'Pause', exact: true }).tap()
    await expect(page.locator('.power')).toHaveText('Paused')
    await toolbar.selectOption('1')
    await open.tap()
    await expect(speed).toHaveValue('1')
    await expect(actual).toHaveText('Paused')
  })

  test('offline sensor presets support setup, Undo and fresh samples on a landscape phone', async ({
    page,
    context,
  }) => {
    await page.setViewportSize({ width: 568, height: 320 })
    await page.goto('./?lab=15')
    await page.waitForFunction(() => !!navigator.serviceWorker.controller)
    await context.setOffline(true)
    const button = (name: string) => page.getByRole('button', { name, exact: true })
    const guide = page.getByTitle('Lab guide and inspector')
    await guide.tap()
    await button('Set -20 °C').tap()
    await expect(button('Set -20 °C')).toHaveAttribute('aria-pressed', 'true')
    await page.keyboard.press('Control+z')
    await expect(button('Set 25 °C')).toHaveAttribute('aria-pressed', 'true')
    await page.keyboard.press('Control+Shift+z')
    await page.getByTitle('Step 1 ms').tap()
    const sample = page.locator('.sampleReadout')
    await expect(sample).toContainText('0.433333 V')
    await expect(sample).toContainText('→ 88')
    await button('Log sample').tap()
    await button('See bits').tap()
    await expect(page.locator('.guide')).toHaveCount(0)
    await expect(page.locator('.adcSum')).toContainText('64 + 16 + 8 = 88')
    await page.getByTitle('Lab notebook').tap()
    await expect(page.getByLabel('Lab notes')).toHaveValue(/NTC1 -20 °C .*0\.433333 V → 88/)
    await page.goto('./?lab=14')
    await guide.tap()
    await button('Set 1000 lx').tap()
    await page.getByTitle('Step 1 ms').tap()
    await expect(sample).toContainText('4.808567 V')
    await expect(sample).toContainText('→ 984')
    await button('Set 1 lx').tap()
    await expect(button('Log sample')).toBeDisabled()
    await button('Run').tap()
    await expect(sample).toContainText('→ 170')
    await expect(sample).not.toContainText('984')
  })

  test('light sweep stays on the board; sensor presets give repeatable divider readings', async ({
    page: p,
    context,
  }) => {
    await p.goto('./?lab=14')
    await p.locator('.run').tap()
    const sensor = p.getByRole('slider', { name: 'LDR1 Illuminance on bench' })
    await sensor.waitFor()
    const box = (await sensor.boundingBox())!
    const x = box.x + box.width / 2,
      y = box.y + box.height / 2
    const session = await context.newCDPSession(p)
    await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] })
    await session.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [{ x, y: y - 150 }],
    })
    await expect(p.locator('.controlReadout')).toContainText('1200 lx')
    await expect(p.locator('.controlReadout')).toContainText('4.831 V')
    await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await expect(p.locator('.guide')).toHaveCount(0)
    await sensor.tap()
    await p.getByRole('button', { name: 'Set 100 lx' }).tap()
    await expect(p.locator('.inspector')).toContainText('4.168 V')
    await expect(p.locator('.power')).toHaveText('Running')
  })
})
