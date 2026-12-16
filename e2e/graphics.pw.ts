import { expect, test, type Page, type Route } from '@playwright/test'
import { readFileSync } from 'node:fs'

test.use({ serviceWorkers: 'block' })

async function graphics(page: Page, flat: boolean) {
  await page.getByTitle('Lab settings').click()
  await page.getByLabel(/Lightweight 2D/).setChecked(flat)
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('bench')).toHaveAttribute('data-graphics', flat ? '2d' : '3d')
}
async function trace(page: Page) {
  const pending = page.waitForEvent('download')
  await page.getByTitle('Export trace JSON').click()
  return readFileSync(await (await pending).path())
}

test('a delayed renderer picks up current edits; changing graphics preserves the paused trace', async ({
  page,
}) => {
  const module = Promise.withResolvers<Route>()
  await page.route('**/renderer-*.js', (r) => module.resolve(r), { times: 1 })
  await page.goto('./?lab=1', { waitUntil: 'domcontentloaded' })
  const bench = page.getByTestId('bench')
  await expect(bench).toHaveAttribute('data-graphics', 'loading')
  const led = page.locator('circle[data-id="LED1"]')
  await led.click()
  await page.keyboard.press('ArrowRight')
  await page.getByTitle('Zoom in').click()
  await page.getByTitle('Step 1 ms').click()
  await expect(page.locator('.power')).toHaveText('Paused')
  const before = await trace(page)
  const target = await led.boundingBox()
  await (await module.promise).continue()
  await expect(bench).toHaveAttribute('data-graphics', '3d')
  await expect(bench.locator('canvas')).toBeVisible()
  expect(await led.boundingBox()).toEqual(target)
  await graphics(page, true)
  await expect(bench.locator('canvas')).toHaveCount(0)
  expect(await led.boundingBox()).toEqual(target)
  expect(await trace(page)).toEqual(before)
  await expect(page.getByTitle('Undo')).toHaveText('1')
  await page.getByTitle('Undo').click()
  await page.locator('.run').click()
  await page.keyboard.down('Space')
  await expect(page.locator('.readouts')).toContainText('2.899 mA')
  await page.keyboard.up('Space')
  await graphics(page, false)
  await expect(page.locator('.power')).toHaveText('Running')
  await expect(page.getByTitle('Redo')).toHaveText('1')
})

test('a restored context repaints a paused bench without a camera move', async ({ page }) => {
  await page.goto('./?lab=1')
  const bench = page.getByTestId('bench')
  await expect(bench).toHaveAttribute('data-graphics', '3d')
  const canvas = bench.locator('canvas')
  const extension = await canvas.evaluateHandle((el: HTMLCanvasElement) =>
    el.getContext('webgl2')!.getExtension('WEBGL_lose_context'),
  )
  await extension.evaluate((gl) => gl!.loseContext())
  await expect(bench).toHaveAttribute('data-graphics', 'lost')
  await page.getByTitle('Step 1 ms').click()
  await expect(page.locator('.power')).toHaveText('Paused')
  const before = await trace(page)
  await extension.evaluate((gl) => gl!.restoreContext())
  await expect(bench).toHaveAttribute('data-graphics', '3d')
  // Check the drawn board surfaces, not just the visibility of the canvas.
  const alpha = await canvas.evaluate((el: HTMLCanvasElement) => {
    const gl = el.getContext('webgl2')!
    const pixel = new Uint8Array(4)
    return [0.25, 0.75].map((x) => {
      gl.readPixels(el.width * x, el.height / 2, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel)
      return pixel[3]
    })
  })
  expect(alpha).toEqual([255, 255])
  expect(await trace(page)).toEqual(before)
})

test('the saved 2D view opens another lesson without requesting WebGL or allocating a context', async ({
  page,
}) => {
  await page.goto('./?lab=1')
  await graphics(page, true)
  const requests: string[] = []
  page.on('request', (r) => {
    if (/\/(?:webgl|renderer)-.*\.js$/.test(r.url())) requests.push(r.url())
  })
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = new Proxy(HTMLCanvasElement.prototype.getContext, {
      apply(fn, self, args) {
        if (args[0] === 'webgl2') document.documentElement.dataset.webgl = 'used'
        return Reflect.apply(fn, self, args)
      },
    })
  })
  await page.goto('./?lab=12')
  await expect(page.getByTestId('bench')).toHaveAttribute('data-graphics', '2d')
  await page.getByTitle('Step 1 ms').click()
  await expect(page.locator('.readouts')).toContainText('3.15')
  expect(requests).toEqual([])
  await expect(page.locator('html')).not.toHaveAttribute('data-webgl', 'used')
  await graphics(page, false)
  await expect(page.locator('html')).toHaveAttribute('data-webgl', 'used')
  await expect(page.locator('.readouts')).toContainText('3.15')
})

test('switching to 2D during a renderer fetch keeps the live controls attached to a moving board', async ({
  page,
}) => {
  const module = Promise.withResolvers<Route>()
  await page.route('**/renderer-*.js', (r) => module.resolve(r), { times: 1 })
  await page.goto('./?lab=29', { waitUntil: 'domcontentloaded' })
  const bench = page.getByTestId('bench')
  await expect(bench).toHaveAttribute('data-graphics', 'loading')
  const pending = await module.promise
  await graphics(page, true)
  const fetched = page.waitForResponse(pending.request().url())
  await pending.continue()
  await (await fetched).finished()

  await page.locator('.run').click()
  const light = bench.getByRole('slider', { name: /LDR1/ })
  const contact = bench.getByRole('switch', { name: /DS1 switch 1/ })
  await expect(light).toHaveAttribute('aria-valuenow', '10')
  const before = await Promise.all([light.boundingBox(), contact.boundingBox()])
  const board = (await bench.locator('[data-board=breadboard]').boundingBox())!
  await page.mouse.move(board.x + 7, board.y + 45)
  await page.mouse.down()
  await page.mouse.move(board.x + 46, board.y + 63, { steps: 4 })
  await expect(page.locator('.carried')).toContainText('Wires stay connected')
  for (const [i, control] of [light, contact].entries()) {
    const pos = (await control.boundingBox())!
    expect(pos.x - before[i]!.x).toBeCloseTo(39, 1)
    expect(pos.y - before[i]!.y).toBeCloseTo(18, 1)
  }
  await page.mouse.up()
  await contact.click()
  await expect(contact).toHaveAttribute('aria-checked', 'false')
  await light.press('End')
  await expect(light).toHaveAttribute('aria-valuetext', '1200 lx')
  await expect(bench).toHaveAttribute('data-graphics', '2d')
  await expect(bench.locator('canvas')).toHaveCount(0)
  await expect(page.locator('.power')).toHaveText('Running')
})
