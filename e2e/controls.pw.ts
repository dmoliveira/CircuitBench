import { expect, test } from '@playwright/test'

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
