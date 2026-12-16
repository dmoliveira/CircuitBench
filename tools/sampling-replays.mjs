// node --import tsx tools/sampling-replays.mjs [preview URL]
// Capture the actual downloads on a phone, then cold-boot every archive
// offline. Compare the full trace with a fresh run at requested deadlines.
import assert from 'node:assert/strict'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { chromium } from 'playwright'
import { capture, windowAt } from '../packages/instruments/index.ts'
import { greenhouse, scanCsv } from '../packages/instruments/greenhouse.ts'
import { pulses, pulseOrigin } from '../packages/lessons/sampling.ts'
import { Lab } from '../packages/runtime/index.ts'
import { unpack } from '../packages/schema/project.ts'
import { example } from '../packages/topology/examples.ts'

const url = process.argv[2] ?? 'http://127.0.0.1:4197/'
const directory = 'build/timing-data'
const manifest = JSON.parse(readFileSync('fixtures/firmware/manifest.json'))
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true })
  page.setDefaultTimeout(15000)
  const button = (name) => page.getByRole('button', { name, exact: true })
  async function save(action, name) {
    const pending = page.waitForEvent('download')
    await action.tap()
    const data = readFileSync(await (await pending).path())
    writeFileSync(name, data)
    return data
  }
  await page.goto(new URL('?lab=29', url).href)
  await page.waitForFunction(() => !!navigator.serviceWorker.controller)
  await page.context().setOffline(true)
  await page.reload()
  await button('Timing').tap()
  let bytes = 0,
    count = 0
  const copies = []
  for (const { label, offset, width } of pulses) {
    const dir = `${directory}/${label}`
    mkdirSync(dir, { recursive: true })
    await button(label).tap()
    const report = JSON.parse(await save(button('Timing JSON'), `${dir}/sampling.json`))
    assert.deepEqual(report.requested, [
      { id: 'DS1', cycle: pulseOrigin + offset, value: 0 },
      { id: 'DS1', cycle: pulseOrigin + offset + width, value: 3 },
    ])
    assert.equal(report.trials.length, 2)
    for (const trial of report.trials) {
      const { program, hexSha256 } = trial
      assert.equal(hexSha256, manifest[program].hex)
      const file = `${dir}/${program}`
      const name = `${program}.cbench`
      const buffer = await save(page.getByTitle(`Download ${name}`), `${file}.cbench`)
      const project = await unpack(buffer)
      assert.deepEqual(project.circuit, example('greenhouse'))
      assert.equal(project.image, readFileSync(`fixtures/firmware/${program}.hex`, 'utf8'))
      assert.equal(project.source, readFileSync(`fixtures/firmware/${program}/${program}.ino`, 'utf8'))
      const lab = new Lab(project.circuit, project.image)
      lab.events = report.requested.slice()
      lab.advance(130 * 16000)
      const frame = lab.frame(true)
      const result = greenhouse(frame)
      assert.equal(frame.cycle, project.end)
      assert.deepEqual(frame.log, project.events)
      assert.deepEqual(trial.applied, frame.log)
      assert.deepEqual(trial.scans, result.scans)
      const trace = capture(frame, 'uno', hexSha256, {
        probes: ['A4', 'A5'].map((pin) => ({ pin, reference: 'GND' })),
        window: windowAt(frame.cycle, 20 * 160000),
        cursors: [],
      })
      copies.push({ name, file, buffer, trace, csv: scanCsv(result) })
      count += result.scans.length
    }
  }
  await page.getByTitle('Close', { exact: true }).tap()
  for (const { name, file, buffer, trace, csv } of copies) {
    await page
      .locator('input[accept=".cbench"]')
      .setInputFiles({ name, mimeType: 'application/zip', buffer })
    await page.locator('.toast', { hasText: 'Project opened' }).waitFor()
    await page.getByTitle('Projects and examples').tap()
    await page.getByRole('button', { name: /Replay from reset · 2 events/ }).tap()
    await page.locator('.power', { hasText: 'Paused' }).waitFor()
    const raw = await save(page.getByTitle('Export trace JSON'), `${file}.json`)
    const scan = await save(page.getByTitle('Export greenhouse CSV'), `${file}.csv`)
    assert.ok(raw.equals(Buffer.from(trace)), `${file}: trace differs`)
    assert.ok(scan.equals(Buffer.from(csv)), `${file}: CSV differs`)
    bytes += raw.length + scan.length
  }
  console.log(`${copies.length} offline archives, ${count} scans, ${bytes} trace and CSV bytes matched`)
} finally {
  await browser.close()
}
