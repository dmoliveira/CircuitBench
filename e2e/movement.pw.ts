import { test, expect, type Page } from '@playwright/test'

async function centre(p: Page, selector: string) {
  const loc = p.locator(selector)
  await loc.waitFor()
  const box = await loc.boundingBox()
  if (!box) throw Error('No target: ' + selector)
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
}
const led = 'circle[data-id="LED1"]'
const jumper = 'circle[data-id="W2"][data-end="1"]'
async function grab(p: Page, selector: string) {
  const start = await centre(p, selector)
  await p.mouse.move(start.x, start.y)
  await p.mouse.down()
  return start
}

test('move, rotate and cancel an LED with a single reversible electrical change', async ({
  page: p,
}) => {
  await p.goto('./')
  const undo = p.getByTitle('Undo')
  const start = await grab(p, led)
  const step = (await centre(p, jumper)).x - start.x
  await p.mouse.move(start.x + step * 5, start.y, { steps: 4 })
  await expect(p.locator('.carried')).toContainText('A + d17')
  await expect(p.locator('.carried')).toContainText('K − d19')
  await p.keyboard.press('r')
  await expect(p.locator('.carried')).toContainText('Same conductor')
  await p.keyboard.press('Escape')
  await p.mouse.up()
  await expect(undo).toBeDisabled()
  expect(await centre(p, led)).toEqual(start)
  await grab(p, led)
  await p.mouse.move(start.x, start.y - 2 * step, { steps: 3 })
  await expect(p.locator('.carried')).toContainText('b12 holds R1')
  await p.mouse.up()
  await expect(undo).toBeDisabled()
  await p.locator('.run').click()
  await expect(p.locator('.power')).toHaveText('Running')
  await grab(p, led)
  await p.mouse.move(start.x + step * 5, start.y, { steps: 4 })
  await p.mouse.up()
  await expect(p.locator('.inspector')).toContainText('A + · d17')
  await expect(p.locator('.power')).toHaveText('Paused')
  await p.locator('.run').click()
  await p.keyboard.down('Space')
  await expect(p.locator('.readouts')).toContainText('5.00')
  await expect(p.locator('.readouts')).toContainText('0.000 mA')
  await p.keyboard.up('Space')
  await undo.click()
  await expect(undo).toBeDisabled()
  await p.locator('.run').click()
  await p.keyboard.down('Space')
  await expect(p.locator('.readouts')).toContainText('2.899 mA')
  await p.keyboard.up('Space')
})

test('slide a live board with its parts and wires, then pull one plug', async ({ page: p }) => {
  await p.goto('./')
  await p.locator('.run').click()
  await expect(p.locator('.readouts')).toContainText('5.00')
  const before = await centre(p, led),
    plug = await centre(p, jumper)
  const start = await grab(p, '[data-board=breadboard]')
  await p.mouse.move(start.x - 22, start.y + 35, { steps: 4 })
  await p.mouse.up()
  await expect(p.locator('.power')).toHaveText('Running')
  const after = await centre(p, led),
    moved = await centre(p, jumper)
  expect(after.x - before.x).toBeCloseTo(-22, 0)
  expect(after.y - before.y).toBeCloseTo(35, 0)
  expect(moved.y - plug.y).toBeCloseTo(35, 0)
  await p.keyboard.down('Space')
  await expect(p.locator('.readouts')).toContainText('2.899')
  await p.keyboard.up('Space')
  await grab(p, jumper)
  await p.mouse.move(moved.x + 4 * (moved.x - after.x), moved.y, { steps: 5 })
  await expect(p.locator('.carried')).toContainText('GND → a18')
  await p.mouse.up()
  await expect(p.locator('.power')).toHaveText('Paused')
  await expect(p.locator('.inspector')).toContainText('2 · a18')
  await p.getByTitle('Undo').click()
  expect(await centre(p, jumper)).toEqual(moved)
  await p.getByTitle('Undo').click()
  expect(await centre(p, led)).toEqual(before)
})

test('drawer drop uses body centre, arrow precision and the original lead order', async ({
  page: p,
}) => {
  await p.goto('./')
  const origin = await centre(p, led),
    step = (await centre(p, jumper)).x - origin.x
  await grab(p, '[title="Place LED"]')
  await p.mouse.move(origin.x + 5 * step, origin.y + 2, { steps: 6 })
  await p.mouse.up()
  await expect(p.locator('.inspector')).toContainText('LED2')
  await p.getByRole('button', { name: 'Reverse leads' }).click()
  await p.keyboard.press('ArrowRight')
  await expect(p.locator('.inspector')).toContainText('A + · d20')
  const next = await grab(p, 'circle[data-id="LED2"]')
  await p.mouse.move(next.x - 2 * step, next.y, { steps: 4 })
  await expect(p.locator('.carried')).toContainText('A + d18')
  await p.mouse.up()
  await expect(p.locator('.inspector')).toContainText('K − · d16')
})

test('Shift brings both switch jumpers and the entire move undoes as one edit', async ({ page: p }) => {
  await p.goto('./')
  const sw = 'circle[data-id="SW1"]'
  const blue = 'circle[data-id="W3"][data-end="1"]'
  const ground = 'circle[data-id="W4"][data-end="1"]'
  const oldBlue = await centre(p, blue),
    oldGround = await centre(p, ground)
  const dx = (oldGround.x - oldBlue.x) * -2
  const start = await grab(p, sw)
  await p.mouse.move(start.x + dx, start.y, { steps: 5 })
  expect(await centre(p, blue)).toEqual(oldBlue)
  await p.keyboard.down('Shift')
  await expect(p.locator('.carried')).toContainText('Moving W3, W4')
  expect((await centre(p, blue)).x - oldBlue.x).toBeCloseTo(dx, 0)
  await p.mouse.up()
  await p.keyboard.up('Shift')
  expect((await centre(p, ground)).x - oldGround.x).toBeCloseTo(dx, 0)
  await p.locator('.run').click()
  await p.locator(sw).hover()
  await p.mouse.down()
  await expect(p.locator('.readouts')).toContainText('2.899 mA')
  await p.mouse.up()
  await p.getByTitle('Undo').click()
  await expect(p.getByTitle('Undo')).toBeDisabled()
  expect(await centre(p, sw)).toEqual(start)
  expect(await centre(p, blue)).toEqual(oldBlue)
  expect(await centre(p, ground)).toEqual(oldGround)
})

test('a dial keeps its full lead spacing, voltage and board placement across save and reopen', async ({
  page: p,
}) => {
  await p.goto('./?lab=7')
  const dial = 'circle[data-id=RV1]'
  await p.locator(dial).click()
  await p.locator('.run').click()
  await p.getByLabel('Wiper', { exact: true }).fill('75')
  await expect(p.locator('.readouts')).toContainText('3.75')
  // The white centre now turns the live wiper. Lift by the blue rim.
  const start = await centre(p, dial)
  const rim = (await p.locator(dial).boundingBox())!.width * 0.44
  await p.mouse.move(start.x + rim, start.y)
  await p.mouse.down()
  await p.mouse.move(start.x + rim, start.y - 12, { steps: 3 })
  await p.mouse.up()
  await expect(p.locator('.power')).toHaveText('Paused')
  await expect(p.locator('.inspector .kv span')).toHaveText(['1 · g8', 'W · g14', '3 · g20'])
  // The moved dial covers the centre; grab the bare right side of the channel.
  const board = await centre(p, '[data-board=breadboard]')
  await p.mouse.move(board.x + 120, board.y)
  await p.mouse.down()
  await p.mouse.move(board.x + 190, board.y - 54, { steps: 4 })
  await expect(p.locator('.carried')).toContainText('Wires stay connected')
  await p.mouse.up()
  await p.getByTitle('Home view').click()
  const framed = await centre(p, '[data-board=breadboard]')
  expect(framed.y).toBeLessThan(board.y - 15)
  await p.getByTitle('Projects and examples').click()
  await p.getByRole('button', { name: 'Save in browser', exact: true }).click()
  await expect(p.locator('.toast')).toContainText('Saved')
  await p.reload()
  await p.getByTitle('Projects and examples').click()
  await p.getByRole('button', { name: 'Open saved bench', exact: true }).click()
  await expect(p.locator('.toast')).toContainText('Project opened')
  expect(await centre(p, '[data-board=breadboard]')).toEqual(framed)
  await p.getByTitle('Camera view').click()
  await p.getByText('Breadboard', { exact: true }).click()
  await p.locator(dial).click()
  await expect(p.locator('.inspector .kv span')).toHaveText(['1 · g8', 'W · g14', '3 · g20'])
  await expect(p.getByLabel('Wiper', { exact: true })).toHaveValue('75')
  await p.locator('.run').click()
  await expect(p.locator('.readouts')).toContainText('3.75')
})

test.describe('touch precision', () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } })
  test('pinch over a part changes the camera only; one finger shows both leads and seats the part', async ({
    page: p,
    context,
  }) => {
    await p.goto('./')
    const session = await context.newCDPSession(p)
    const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', ...points: number[][]) =>
      session.send('Input.dispatchTouchEvent', {
        type,
        touchPoints: points.map(([x, y], id) => ({ x, y, id })),
      })
    const { x, y } = await centre(p, led)
    await touch('touchStart', [x - 35, y], [x + 35, y])
    await touch('touchMove', [x - 81, y], [x + 81, y])
    await touch('touchEnd')
    await expect(p.locator('.zoom')).toContainText('231%')
    const undo = p.getByTitle('Undo')
    const redo = p.getByTitle('Redo')
    await expect(undo).toBeDisabled()
    const start = await centre(p, led)
    await touch('touchStart', [start.x, start.y])
    await touch('touchMove', [start.x + 34, start.y])
    await expect(p.getByLabel('Magnified socket positions')).toBeVisible()
    await expect(p.locator('.carried')).toContainText('A + d15')
    await touch('touchEnd')
    await expect(p.locator('.placementLens')).toHaveCount(0)
    await expect(undo).toBeEnabled()
    const seated = await centre(p, led)
    expect(seated.x - start.x).toBeGreaterThan(30)
    // Wait for the tap's click to commit the history change before taking
    // a one-shot geometry reading. The pinch must not add an undo step.
    await undo.tap()
    await expect(undo).toBeDisabled()
    await expect(redo).toBeEnabled()
    expect(await centre(p, led)).toEqual(start)
    await redo.tap()
    await expect(redo).toBeDisabled()
    await expect(undo).toBeEnabled()
    expect(await centre(p, led)).toEqual(seated)
  })
})
