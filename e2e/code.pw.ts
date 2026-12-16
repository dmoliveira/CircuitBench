import { expect, test, type Page } from '@playwright/test'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'

const btn = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const digest = (text: string) => createHash('sha256').update(text).digest('hex').slice(0, 12)
const project = (p: Page) => p.getByTitle('Projects and examples').click()
const editor = (p: Page) => p.getByLabel('Sketch source', { exact: true })
async function edit(p: Page, source: string) {
  await editor(p).click()
  await p.keyboard.press('ControlOrMeta+a')
  await p.keyboard.insertText(source)
}
async function board(p: Page, name: string) {
  await p.getByTitle('Select board').click()
  await btn(p, name).click()
}
async function download(p: Page) {
  const file = p.waitForEvent('download')
  await btn(p, 'Download source').click()
  return readFileSync(await (await file).path(), 'utf8')
}

test('Uno shows the real application and keeps an edited draft separate from a recorded run', async ({
  page: p,
}) => {
  await p.goto('./?lab=2')
  const step = p.getByTitle('Step 1 ms')
  const replay = p.getByRole('button', { name: /Replay from reset/ })
  const info = p.locator('.buildInfo')
  const revisions = info.locator('.revisions code')
  const hex = digest(readFileSync('fixtures/firmware/ButtonLamp.hex', 'utf8'))
  const source = readFileSync('fixtures/firmware/ButtonLamp/ButtonLamp.ino', 'utf8')
  const draft = 'void setup() {}\nvoid loop() {}'
  await expect(btn(p, 'Code')).toHaveAccessibleDescription('Runs supplied firmware')
  await step.click()
  await expect(p.locator('.power')).toHaveText('Paused', { timeout: 18000 })
  await btn(p, 'Code').click()
  await expect(info).toContainText('The wiring starts blank')
  await expect(revisions).toHaveText([hex, digest(source)])
  await edit(p, draft)
  await expect(revisions).toHaveText([hex, digest(draft)])
  await expect(btn(p, 'Run')).toHaveCount(0)
  await expect(step).toBeDisabled()
  await btn(p, 'Bench').click()
  await btn(p, 'Review changes').press('Space')
  await expect(p.locator('.buildCommand')).toBeVisible()
  await expect(info).not.toContainText(/C3|teaching sketch/)
  await expect(p.locator('.power')).toHaveText('Power off')
  await project(p)
  await expect(replay).toBeDisabled()
  await btn(p, 'Use saved HEX').click()
  expect(await download(p)).toBe(draft)
  await btn(p, 'Keep editing').click()
  await expect(editor(p)).toContainText('void setup() {}')
  await expect(p.locator('.saveState')).toHaveText('Saved locally')
  await p.reload()
  await expect(step).toBeDisabled()
  await project(p)
  await expect(replay).toBeDisabled()
  await btn(p, 'How to run my changes').click()
  await expect(revisions).toHaveText([hex, digest(draft)])
  await btn(p, 'Use loaded version').click()
  await btn(p, 'Replace source').click()
  await expect(revisions).toHaveText([hex, digest(source)])
  await project(p)
  await replay.press('Enter')
  await expect(p.locator('.power')).toHaveText('Paused')
  await expect(p.locator('.timer')).toHaveText('00.001 s')
  await btn(p, 'Recover previous draft').click()
  await expect(revisions).toHaveText([hex, digest(draft)])
  await expect(step).toBeDisabled()
  await expect(p.locator('.power')).toHaveText('Power off')
})

test('C3 selects the rejected line and only a successful Apply changes the running sketch', async ({
  page: p,
}) => {
  await p.setViewportSize({ width: 390, height: 844 })
  await p.goto('./?lab=1')
  await board(p, 'ESP32-C3 · Teaching')
  await btn(p, 'Load C3 teaching model').click()
  await expect(btn(p, 'Code')).toHaveAccessibleDescription('Editable teaching sketch')
  await btn(p, 'Code').click()
  const revisions = p.locator('.revisions code')
  await expect(revisions.first()).toHaveText(/^[0-9a-f]{12}$/)
  const original = (await revisions.first().innerText()).trim()
  const bad = `void setup(){
  pinMode(5,INPUT_PULLUP);
  pinMode(4,OUTPUT);
}
void loop(){
  analogWrite(4,128);
  delay(10);
}`
  const good = bad.replace('analogWrite(4,128)', 'digitalWrite(4,HIGH)')
  await edit(p, bad)
  await btn(p, 'Apply teaching sketch').click()
  const issue = p.getByRole('alert')
  await expect(issue).toContainText('Line 6')
  await expect(issue).toContainText('digitalWrite')
  await expect(issue).toBeInViewport({ ratio: 1 })
  expect(await p.evaluate(() => getSelection()?.toString())).toBe('  analogWrite(4,128);')
  await expect(revisions).toHaveText([original, digest(bad)])
  await expect(p.getByTitle('Step 1 ms')).toBeDisabled()
  await btn(p, 'Restore example').click()
  expect(await download(p)).toBe(bad)
  await p.keyboard.press('Escape')
  await btn(p, 'Line 6').click()
  await p.keyboard.insertText('  digitalWrite(4,HIGH);')
  await expect(issue).toHaveCount(0)
  await expect(revisions).toHaveText([original, digest(good)])
  await btn(p, 'Apply teaching sketch').click()
  await expect(revisions).toHaveText([digest(good), digest(good)])
  await p.getByTitle('Step 1 ms').click()
  await expect(p.locator('.readouts')).toContainText('1.256')
  await btn(p, 'Restore example').click()
  await expect(p.getByRole('dialog')).toContainText('current program')
  await btn(p, 'Replace source').click()
  await expect(revisions).toHaveText([original, original])
  await p.getByTitle('Step 1 ms').click()
  await expect(p.locator('.readouts')).toContainText('0.000')
})

test('both board drafts and circuit history survive a round trip with browser storage blocked', async ({
  page: p,
}) => {
  await p.addInitScript(() => Object.defineProperty(window, 'indexedDB', { value: undefined }))
  await p.goto('./?lab=8')
  await btn(p, 'Schematic').click()
  await p.getByRole('button', { name: /W2 · GND/ }).click()
  await btn(p, 'Disconnect wire').click()
  await btn(p, 'Code').click()
  const draft = '// compare contact filtering\nvoid setup() {}\nvoid loop() {}'
  await edit(p, draft)
  await expect(p.locator('.saveState')).toContainText('Not saved')
  await btn(p, 'Replays').click()
  await expect(p.getByLabel('Use my circuit and HEX')).toBeDisabled()
  await btn(p, 'Replay 02 Bounce').click()
  await expect(p.getByRole('dialog')).toContainText('Leave unsaved sketch')
  expect(await download(p)).toBe(draft)
  await btn(p, 'Go back').click()
  await expect(p.locator('.power')).toHaveText('Power off')
  await board(p, 'ESP32-C3 · Teaching')
  await btn(p, 'Load C3 teaching model').click()
  await btn(p, 'Code').click()
  await edit(p, '// unfinished C3')
  await board(p, 'Arduino Uno R3')
  await btn(p, 'Load Uno firmware').click()
  expect(await download(p)).toBe(draft)
  await btn(p, 'Go back').click()
  await board(p, 'Arduino Uno R3')
  await p.getByRole('button', { name: /Return to Arduino Uno R3/ }).click()
  await expect(p.getByTitle('Undo')).toHaveText('1')
  await btn(p, 'Schematic').click()
  const disconnected = p.getByRole('button', { name: /W2 · GND/ })
  await expect(disconnected).toHaveCount(0)
  await p.keyboard.press('ControlOrMeta+z')
  await expect(disconnected).toBeVisible()
  await btn(p, 'Review changes').press('Enter')
  await expect(p.locator('.revisions code').last()).toHaveText(digest(draft))
  await board(p, 'ESP32-C3 · Teaching')
  await p.getByRole('button', { name: /Return to ESP32-C3/ }).click()
  await btn(p, 'Code').click()
  await expect(editor(p)).toHaveText('// unfinished C3')
  await expect(p.getByTitle('Step 1 ms')).toBeDisabled()
})

test('an imported HEX without a source stays runnable and clearly labelled after reload', async ({
  page: p,
}) => {
  await p.goto('./?lab=1')
  await btn(p, 'Code').click()
  await p.locator('input[accept=".hex"]').setInputFiles('tests/fixtures/timed-lamp.hex')
  await expect(p.locator('.footCode')).toHaveText('Imported timed-lamp.hex')
  await expect(p.locator('.saveState')).toHaveText('Saved locally')
  await p.reload()
  await btn(p, 'Code').click()
  await expect(p.locator('.revisions')).toContainText('Source unverified')
  await expect(p.locator('.revisions code')).toHaveText(
    digest(readFileSync('tests/fixtures/timed-lamp.hex', 'utf8')),
  )
  await p.getByTitle('Step 1 ms').click()
  await expect(p.locator('.power')).toHaveText('Paused')
  await edit(p, '// Possible source for this imported program')
  await expect(p.getByTitle('Step 1 ms')).toBeDisabled()
})
