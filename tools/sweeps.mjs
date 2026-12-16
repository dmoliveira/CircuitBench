// Run against the production preview. Match each paused guide observation
// to a real ADC hold in the final CSV, even when a setting was sampled twice.
import assert from 'node:assert/strict'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { chromium } from 'playwright'

const site = process.argv[2] ?? 'http://127.0.0.1:4197/'
const sweeps = [
  ['07', 'Wiper position', '%', [0, 25, 50, 75, 100]],
  ['14', 'Illuminance', 'lx', [1, 10, 100, 1000]],
  ['15', 'Temperature', '°C', [-20, 0, 25, 50, 100]],
  ['18', 'Closed contacts', '', ['Neither', 'DS1.1', 'DS1.2', 'Both']],
]

function chart(lab, title, rows) {
  const height = 158 + 56 * rows.length
  const lines = rows.map(({ label, volts, code }, i) => {
    const delta = i ? `+${code - rows[i - 1].code}` : '—'
    return `  <g transform="translate(0 ${131 + 56 * i})">
    <text x="28">${label}</text>
    <text x="282" text-anchor="end">${volts.toFixed(6)}</text>
    <rect x="308" y="-15" width="284" height="16" rx="4" fill="#34484b"/>
    <rect x="308" y="-15" width="${((284 * code) / 1023).toFixed(2)}" height="16" rx="4" fill="#92efd1"/>
    <text x="676" text-anchor="end" fill="#92efd1">${code}</text>
    <text x="784" text-anchor="end" fill="#ffc378">${delta}</text>
  </g>`
  })
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 812 ${height}" width="812" height="${height}" role="img" aria-labelledby="title desc">
  <title id="title">Lab ${lab} · ${title} and the ten-bit ADC</title>
  <desc id="desc">${rows.map((r) => `${r.label}: ${r.volts.toFixed(6)} V, code ${r.code}.`).join(' ')}</desc>
  <rect width="812" height="${height}" rx="14" fill="#172629"/>
  <g font-family="sans-serif" font-weight="bold" font-size="25" fill="#fff7e7">
    <text x="28" y="43" fill="#ffc378">Lab ${lab}</text>
    <text x="134" y="43">${title}</text>
    <text x="784" y="42" font-size="18" text-anchor="end" fill="#bcd1cf">Uno · 5 V reference · simulation</text>
  </g>
  <g font-family="sans-serif" font-size="19" fill="#c7dbd9">
    <text x="28" y="86">Setting</text>
    <text x="282" y="86" text-anchor="end">A0 hold (V)</text>
    <text x="308" y="86">0</text><text x="592" y="86" text-anchor="end">1023</text>
    <text x="676" y="86" text-anchor="end">Code</text>
    <text x="784" y="86" text-anchor="end">Change</text>
    <text x="28" y="${height - 24}">Change = code minus the previous row’s code. Bars share the same scale.</text>
  </g>
  <rect x="16" y="98" width="780" height="${56 * rows.length}" rx="8" fill="#0f1b1d"/>
  <g font-family="monospace" font-size="23" fill="#f6f6ed">
${lines.join('\n')}
  </g>
</svg>
`
}

const browser = await chromium.launch()
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  page.setDefaultTimeout(20000)
  await page.addInitScript(() => localStorage.setItem('cb-graphics-1', '2d'))
  await page.goto(new URL('notebook/', site).href)
  await page.waitForFunction(() => !!navigator.serviceWorker.controller)
  await page.context().setOffline(true)
  const button = (name) => page.getByRole('button', { name, exact: true })
  mkdirSync('build/sweeps', { recursive: true })
  for (const [lab, title, unit, settings] of sweeps) {
    await page.goto(new URL(`?lab=${Number(lab)}`, site).href)
    await page.locator('.sampleGuide').waitFor()
    for (const [i, value] of settings.entries()) {
      if (unit) await button(`Set ${value} ${unit}`).click()
      else {
        for (const bit of [1, 2]) {
          const pole = page.getByRole('switch', { name: `DS1.${bit}`, exact: true })
          if ((await pole.isChecked()) !== !!(i & bit)) await pole.click()
        }
      }
      assert.ok(await button('Log sample').isDisabled())
      await button('Run').click()
      await page.locator('.sampleReadout b').waitFor()
      await button('Pause').click()
      await page.locator('.power', { hasText: 'Paused' }).waitFor()
      await button('Log sample').click()
    }
    await button('See bits').click()
    const file = page.waitForEvent('download')
    await page.getByTitle('Export ADC CSV').click()
    const csv = readFileSync(await (await file).path(), 'utf8')
    writeFileSync(`build/sweeps/lab${lab}.csv`, csv)
    const [header, ...samples] = csv.trim().split(/\r?\n/)
    const fields = header.split(',')
    const holds = new Map()
    for (const sample of samples) {
      const row = Object.fromEntries(sample.split(',').map((v, i) => [fields[i], v]))
      assert.equal(row.pin, 'A0')
      assert.equal(row.fallback, '0')
      assert.equal(+row.reference_V, 5)
      assert.equal(+row.code, Math.min(1023, Math.floor((1024 * +row.input_V) / 5)))
      holds.set(row.hold_tick, { volts: +row.input_V, code: +row.code })
    }
    await page.getByTitle('Lab notebook').click()
    const notes = (await page.getByLabel('Lab notes').inputValue()).trim().split('\n')
    assert.equal(notes.length, settings.length)
    const rows = notes.map((text, i) => {
      const sample = holds.get(text.match(/hold tick (\d+)$/)?.[1])
      assert.ok(sample && text.includes(`${sample.volts.toFixed(6)} V → ${sample.code} /`), text)
      if (unit) assert.ok(text.includes(` ${settings[i]}${unit === '%' ? '' : ' '}${unit} ·`))
      else {
        for (const bit of [1, 2]) assert.ok(text.includes(`DS1.${bit} ${i & bit ? 'closed' : 'open'}`))
      }
      const label = `${settings[i]}${unit ? ' ' + unit : ''}`.replace('-', '−')
      return { label, ...sample }
    })
    writeFileSync(`docs/images/sweep-${lab}.svg`, chart(lab, title, rows))
    console.log(lab, holds.size, 'holds · logged codes:', ...rows.map((row) => row.code))
  }
} finally {
  await browser.close()
}
