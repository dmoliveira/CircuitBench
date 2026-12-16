import { test, expect, type Page, type Route } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { strToU8, unzipSync, zipSync } from 'fflate'

const projects = (p: Page) => p.getByTitle('Projects and examples').click()
const stored = (p: Page) => expect(p.locator('.saveState')).toHaveText('Saved locally')

test.describe('on-demand lesson files', () => {
  test.use({ serviceWorkers: 'block' })

  test('a failed lesson link retries the requested worksheet without opening a different circuit', async ({
    page: p,
  }) => {
    const images: string[] = []
    p.on('request', (r) => {
      if (/\/Greenhouse-.*\.hex$/.test(r.url())) images.push(r.url())
    })
    await p.route('**/Greenhouse-*.ino', (r) => r.fulfill({ body: 'stale response' }), { times: 1 })
    await p.goto('./?lab=29#notebook')
    await expect(p.getByRole('alert')).toContainText('could not be loaded or verified')
    await expect(p.getByRole('heading')).toHaveText('Lab 29 · Greenhouse dashboard')
    await expect(p.getByTitle('Step 1 ms')).toHaveCount(0)
    const source = p.waitForResponse('**/Greenhouse-*.ino')
    await p.getByRole('button', { name: 'Try again' }).click()
    expect((await source).ok()).toBe(true)
    await expect(p.getByRole('dialog', { name: 'Lab notebook' })).toBeVisible()
    await expect(p.locator('.footCode')).toHaveText('Greenhouse.hex')
    expect(images).toHaveLength(1)
    await expect(p).toHaveURL(/\?lab=29#notebook$/)
  })

  test('wrong and cancelled sketches leave the recording intact; restoring replaces the edited text', async ({
    page: p,
  }) => {
    await p.goto('./?lab=1')
    await p.getByTitle('Step 1 ms').click()
    await expect(p.locator('.power')).toHaveText('Paused')
    const trace = async () => {
      const file = p.waitForEvent('download')
      await p.getByTitle('Export trace JSON').click()
      return readFileSync(await (await file).path())
    }
    const baseline = await trace()
    const open = async () => {
      await projects(p)
      await p.getByRole('button', { name: '05 Voltage divider', exact: true }).click()
    }
    const hex = '**/ReadA0-*.hex'
    // A complete but unrelated application must fail even though the HTTP
    // request succeeded and the file is valid Intel HEX.
    await p.route(hex, (r) => r.fulfill({ path: 'fixtures/firmware/Blink.hex' }), { times: 1 })
    await open()
    await expect(p.locator('.toast')).toContainText('Could not load the sketch')
    expect(await trace()).toEqual(baseline)

    const held = Promise.withResolvers<Route>()
    await p.route(hex, (r) => held.resolve(r), { times: 1 })
    await open()
    await expect(p.getByRole('dialog', { name: 'Opening project' })).toBeVisible()
    await p.keyboard.press('Escape')
    const finished = p.waitForResponse(hex)
    await (await held.promise).continue()
    await (await finished).finished()
    expect(await trace()).toEqual(baseline)
    await expect(p.locator('.footCode')).toHaveText('ButtonLamp.hex')

    await open()
    await expect(p.locator('.footCode')).toHaveText('ReadA0.hex')
    await p.getByRole('button', { name: 'Code', exact: true }).click()
    const editor = p.locator('.cm-content')
    await editor.click()
    await p.keyboard.press('ControlOrMeta+a')
    await p.keyboard.insertText('// unsaved changes')
    await expect(p.locator('.buildInfo')).toContainText('Edited source')
    await p.getByRole('button', { name: 'Restore example' }).click()
    await expect(p.getByRole('dialog')).toContainText('edited draft')
    await p.getByRole('button', { name: 'Replace source' }).click()
    await expect(editor).toContainText('analogRead(A0)')
    await expect(editor).not.toContainText('unsaved changes')
    await stored(p)
    let downloads = 0
    await p.route(/\.(ino|hex)$/, (route) => {
      downloads++
      return route.abort()
    })
    await p.reload()
    await expect(p.locator('.footCode')).toHaveText('ReadA0.hex')
    await p.getByTitle('Step 1 ms').click()
    await expect(p.locator('.power')).toHaveText('Paused')
    expect(downloads).toBe(0)
  })
})

test('worksheet reading marks survive reload and returning to the bench preserves a paused measurement', async ({
  page: p,
}) => {
  await p.goto('./?lab=12')
  await p.getByTitle('Step 1 ms').click()
  await expect(p.locator('.power')).toHaveText('Paused')
  await p.locator('.scopeGrid').press('End')
  await p.getByTitle('Lab notebook').click()
  await p.getByLabel('Lab notes').fill('At τ: 3.151 V')
  await p.getByRole('checkbox', { name: 'Read by me' }).check()
  expect(await p.evaluate(() => localStorage.getItem('cb-done-1-11'))).toBe('1')
  await p.getByRole('button', { name: 'Back to lab' }).click()
  await expect(p.locator('.cursor')).toContainText('3.151 V')
  await p.reload()
  await p.getByTitle('Lab notebook').click()
  await expect(p.getByLabel('Lab notes')).toHaveValue('At τ: 3.151 V')
  await expect(p.getByRole('checkbox', { name: 'Read by me' })).toBeChecked()
  await p.getByRole('button', { name: /Measure a GPIO driver/ }).click()
  await expect(p.getByLabel('Lab notes')).toHaveValue('')
  await p.getByRole('button', { name: 'Open lab' }).click()
  await expect(p.getByLabel('Channel 1 reference')).toHaveValue('b21')
})

test('blocked worksheet storage keeps a usable lab and exports temporary notes across lessons', async ({
  page: p,
}) => {
  await p.setViewportSize({ width: 390, height: 844 })
  await p.addInitScript(() =>
    Object.defineProperty(window, 'localStorage', {
      get() {
        throw new DOMException('Disabled', 'SecurityError')
      },
    }),
  )
  await p.goto('./?lab=19#notebook')
  await expect(p.locator('.notebook [aria-current=page]')).toBeInViewport({ ratio: 1 })
  await expect(p.locator('.notebook').getByRole('status')).toContainText('temporary')
  const text = 'R1: 1 kΩ\nEstimate: 24.84 Ω'
  await p.getByLabel('Lab notes').fill(text)
  await p.getByRole('checkbox', { name: 'Read by me' }).check()
  await p.getByRole('button', { name: /Four levels, one pin/ }).click()
  await p.getByLabel('Lab notes').fill('511 counts')
  await p.keyboard.press('Escape')
  await p.getByTitle('Lab notebook').click()
  await expect(p.getByLabel('Lab notes')).toHaveValue(text)
  const file = p.waitForEvent('download')
  await p.getByText('Download notes', { exact: true }).click()
  const notes = readFileSync(await (await file).path(), 'utf8')
  expect(notes).toContain('511 counts')
  expect(notes).toContain('Lab 19 · Measure a GPIO driver · Read by me')
  expect(notes).toContain(text)
  await p.getByRole('button', { name: 'Back to lab' }).click()
  await p.getByTitle('Step 1 ms').click()
  await expect(p.locator('.power')).toHaveText('Paused')
})

test('one setup sweep takes one undo and local copies can be renamed and removed', async ({
  page: p,
}) => {
  await p.goto('./?lab=7')
  const dial = p.locator('circle[data-id=RV1]')
  await dial.click()
  const wiper = p.getByLabel('Wiper', { exact: true })
  const box = (await wiper.boundingBox())!
  await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await p.mouse.down()
  await p.mouse.move(box.x + box.width * 0.85, box.y + box.height / 2, { steps: 12 })
  await p.mouse.up()
  expect(Number(await wiper.inputValue())).toBeGreaterThan(80)
  await expect(p.getByTitle('Undo')).toHaveText('1')
  await p.getByTitle('Undo').click()
  await dial.click()
  await expect(wiper).toHaveValue('50')
  await stored(p)
  await projects(p)
  await p.getByLabel('Project name').fill('Custom probe')
  await expect(p.locator('.openLocal b')).toHaveText('Custom probe')
  await p.getByTitle('Remove local copy of Custom probe').click()
  await p.getByRole('button', { name: 'Remove', exact: true }).click()
  await expect(p.locator('.localList')).toHaveCount(0)
  await expect(p.locator('.saveInfo')).not.toContainText('Saved locally')
  await p.reload()
  await expect(p.getByTitle('Redo')).toBeDisabled()
})

test('same-name autosaves and snapshots identify the board and the actual wiring', async ({
  page: p,
}) => {
  await p.goto('./?lab=1')
  await p.getByRole('button', { name: 'Schematic', exact: true }).click()
  await p.getByRole('button', { name: /W2 · GND/ }).click()
  await p.getByRole('button', { name: 'Disconnect wire' }).click()
  await stored(p)
  await p.getByTitle('Select board').click()
  await p.getByRole('button', { name: 'ESP32-C3 · Teaching' }).click()
  await p.getByRole('button', { name: 'Load C3 teaching model' }).click()
  await expect(p.getByTitle('Select board')).toHaveAccessibleName('ESP32-C3')
  await p.getByTitle('Step 1 ms').click()
  await stored(p)
  await p.keyboard.press('Control+s')
  await expect(p.locator('.toast')).toContainText('Saved to this browser')
  await p.reload()
  await projects(p)
  const copies = p.locator('.openLocal').filter({ hasText: 'Button & LED' })
  await expect(copies).toHaveCount(3)
  await expect(copies.locator('svg.benchThumb')).toHaveCount(3)
  const uno = copies.filter({ hasText: 'Uno R3' })
  await expect(uno).toContainText('3 parts · 3 wires')
  await expect(uno.locator('polyline')).toHaveCount(3)
  await uno.click()
  await expect(p.getByTitle('Select board')).toHaveAccessibleName('Arduino Uno R3')
  await p.getByTitle('Undo').click()
  await stored(p)
  await projects(p)
  await expect(uno).toContainText('3 parts · 4 wires')
  await expect(uno.locator('polyline')).toHaveCount(4)
  const snapshot = copies.filter({ hasText: 'Snapshot' })
  await expect(snapshot).toContainText('ESP32-C3')
  await snapshot.click()
  await expect(p.getByTitle('Select board')).toHaveAccessibleName('ESP32-C3')
  await expect(p.getByTitle('Undo')).toBeDisabled()
  await expect(p.locator('.power')).toHaveText('Power off')
})

test('resuming in a new tab restores both sides of history and the sketch, without changing lesson links', async ({
  page: p,
  context,
}) => {
  await p.goto('./?lab=1')
  await p.locator('circle[data-id=LED1]').click()
  await p.keyboard.press('ArrowRight')
  await p.keyboard.press('ArrowRight')
  await p.keyboard.press('Control+z')
  await p.getByText('Code', { exact: true }).click()
  await p.locator('.cm-content').click()
  await p.keyboard.insertText('// experiment 314\n')
  await expect(p.locator('.buildInfo')).toContainText('Edited source')
  await stored(p)
  await p.close()
  const q = await context.newPage()
  await q.goto('./')
  await expect(q.locator('.power')).toHaveText('Power off')
  await expect(q.getByTitle('Undo')).toHaveText('1')
  await expect(q.getByTitle('Redo')).toHaveText('1')
  await q.keyboard.press('Control+y')
  await q.locator('circle[data-id=LED1]').click()
  await expect(q.locator('.inspector')).toContainText('A + · d14')
  await q.getByText('Code', { exact: true }).click()
  await expect(q.locator('.cm-content')).toContainText('experiment 314')
  await expect(q.locator('.buildInfo')).toContainText('Edited source')
  await q.goto('./?lab=7')
  await expect(q.locator('circle[data-id=RV1]')).toBeVisible()
  await expect(q.getByTitle('Undo')).toBeDisabled()
  await projects(q)
  await q.locator('.openLocal').filter({ hasText: 'Button & LED' }).click()
  await expect(q.getByTitle('Undo')).toHaveText('2')
})

test('portable export restores live controls and rejects a changed source before touching the active bench', async ({
  page: p,
}) => {
  await p.goto('./?lab=7')
  await projects(p)
  await p.getByLabel('Project name').fill('Dial lab')
  await p.keyboard.press('Escape')
  await p.locator('circle[data-id=RV1]').click()
  await p.locator('.run').click()
  await p.getByRole('button', { name: 'Set 75 %' }).click()
  await expect(p.locator('.readouts')).toContainText('3.75')
  const download = p.waitForEvent('download')
  await p.keyboard.press('Control+Shift+s')
  const file = await download
  expect(file.suggestedFilename()).toBe('Dial lab.cbench')
  const buffer = readFileSync(await file.path())
  const contents = unzipSync(buffer)
  expect(Object.keys(contents).sort()).toEqual([
    'Sketch.ino',
    'application.hex',
    'part-lock.json',
    'project.json',
  ])
  expect(JSON.parse(new TextDecoder().decode(contents['project.json'])).schema).toBe(2)
  await p.goto('./?lab=1')
  await p.locator('.run').click()
  await expect(p.locator('.readouts')).toContainText('5.00')
  const upload = async (data: Buffer) => {
    await projects(p)
    const chooser = p.waitForEvent('filechooser')
    await p.getByText('Import .cbench', { exact: true }).click()
    await (await chooser).setFiles({ name: 'my lab.cbench', mimeType: 'application/zip', buffer: data })
  }
  await upload(Buffer.from(zipSync({ ...contents, 'Sketch.ino': strToU8('// changed') })))
  await expect(p.locator('.toast')).toContainText('lock mismatch')
  await expect(p.locator('.power')).toHaveText('Running')
  await p.keyboard.down('Space')
  await expect(p.locator('.readouts')).toContainText('2.899')
  await p.keyboard.up('Space')
  await upload(buffer)
  await expect(p.locator('.toast')).toContainText('Project opened')
  await expect(p.locator('.power')).toHaveText('Power off')
  await expect(p.locator('.project span')).toHaveText('Dial lab')
  await p.locator('circle[data-id=RV1]').click()
  await expect(p.getByLabel('Wiper', { exact: true })).toHaveValue('75')
  await p.locator('.run').click()
  await expect(p.locator('.readouts')).toContainText('3.75')
})

test('concurrent edits fork a stale draft and an explicit snapshot is independent', async ({
  page: p,
  context,
}) => {
  await p.goto('./?lab=7')
  const dial = 'circle[data-id=RV1]'
  await p.locator(dial).click()
  await p.getByRole('button', { name: 'Set 75 %' }).click()
  await stored(p)
  const q = await context.newPage()
  await q.goto('./')
  await q.locator(dial).click()
  await expect(q.getByLabel('Wiper', { exact: true })).toHaveValue('75')
  await p.getByRole('button', { name: 'Set 25 %' }).click()
  await stored(p)
  await q.getByRole('button', { name: 'Set 100 %' }).click()
  await stored(q)
  await q.keyboard.press('Control+s')
  await expect(q.locator('.toast')).toContainText('Saved to this browser')
  await q.getByRole('button', { name: 'Set 50 %' }).click()
  await stored(q)
  await p.reload()
  await p.locator(dial).click()
  await expect(p.getByLabel('Wiper', { exact: true })).toHaveValue('25')
  await projects(p)
  await expect(p.locator('.openLocal').filter({ hasText: 'Autosave' })).toHaveCount(2)
  await p.locator('.openLocal').filter({ hasText: 'Snapshot' }).click()
  await expect(p.locator('.toast')).toContainText('Project opened')
  await p.locator(dial).click()
  await expect(p.getByLabel('Wiper', { exact: true })).toHaveValue('100')
  await expect(p.getByTitle('Undo')).toHaveText('2')
})
