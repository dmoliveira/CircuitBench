// Rebuild the Lab 12 figure and workbook input with a production preview on
// port 4197. Each preset discharges C1 in the same offline sketch execution.
import assert from 'node:assert/strict'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { chromium } from 'playwright'

const site = process.argv[2] ?? 'http://127.0.0.1:4197/'
const target = 5 * (1 - Math.exp(-1))
const tick = (s) => Number(BigInt(s.tPs) / 62500n)
const ms = (ticks) => (ticks / 16000).toFixed(3)
const volts = (s) => s.values.A0
const colours = ['#92efd1', '#ffbf68', '#8acbff']
const presets = [0.5, 1, 2]

function analyse(rows, cap) {
  const start = tick(rows[0])
  const elapsed = (s) => tick(s) - start
  const tau = 16000 * cap
  const grid = rows.filter((s) => elapsed(s) % 160 === 0)
  assert.equal(grid.length, (5 * tau) / 160 + 1)
  assert.ok(Math.abs(volts(rows[0])) < 1e-7)
  // The ADC can observe a partial interval. Only full 10 µs steps advance
  // the expected voltage. Check the recorded current as well as A0.
  let previous = 0
  let time = 0
  let residual = 0
  for (const s of rows.slice(1)) {
    const dt = elapsed(s) - time
    assert.ok(dt > 0 && dt <= 160)
    const fraction = dt / tau
    const expected = (previous + 5 * fraction) / (1 + fraction)
    residual = Math.max(residual, Math.abs(volts(s) - expected))
    assert.equal(s.values['I:A0'], 0)
    assert.ok(Math.abs((5 - volts(s)) / 1000 - s.values.R1) < 1e-12)
    assert.ok(Math.abs(s.values.R1 - s.values.C1) < 1e-12)
    if (dt === 160) {
      previous = expected
      time = elapsed(s)
    }
  }
  assert.ok(residual < 1e-12)
  const point = rows.find((s) => elapsed(s) === tau)
  const first = rows.find((s) => volts(s) >= target)
  const final = grid.at(-1)
  assert.equal(elapsed(first), tau + 160)
  assert.equal(elapsed(final), 5 * tau)
  const error = (volts(point) - target) * 1000
  console.log(
    `${cap} µF · start ${start} · ${rows.length} states · ${volts(point).toFixed(6)} V at τ · ${error.toFixed(3)} mV · max residual ${residual} V`,
  )
  return { cap, start, rows, tau, point, error, crossing: elapsed(first), final }
}

function figure(trials) {
  // Only show the common 0–2.5 ms interval. The table uses each complete run.
  const x = (ticks) => (84 + (540 * ticks) / 40000).toFixed(2)
  const y = (v) => (288 - 43 * v).toFixed(2)
  const curves = trials.map(({ rows, start, point, tau, cap }, i) => {
    const common = rows.filter((s) => tick(s) - start <= 40000)
    const steps = common.slice(1).map((s) => `H${x(tick(s) - start)}V${y(volts(s))}`)
    const colour = colours[i]
    const line = Number(y(volts(common.at(-1))))
    const label = [73, 103, 137][i]
    return `    <g fill="${colour}">
      <path d="M${x(tau)} 288V${y(volts(point))}" stroke="${colour}" stroke-width="2" stroke-dasharray="4 5" opacity=".7"/>
      <path d="M84 288${steps.join('')}" fill="none" stroke="${colour}" stroke-linejoin="round" stroke-width="2.7"/>
      <circle cx="${x(tau)}" cy="${y(volts(point))}" r="6" stroke="#111e20" stroke-width="2"/>
      <path d="M624 ${line}L648 ${label}H663" fill="none" stroke="${colour}" stroke-width="2"/>
      <text x="677" y="${label + 7}" font-size="21" font-weight="bold">${cap} µF</text>
    </g>`
  })
  const table = trials.map(
    ({ cap, tau, point, error, crossing, final }, i) =>
      `    <g transform="translate(0 ${396 + i * 35})">
      <text x="26" text-anchor="start" fill="${colours[i]}">${cap} µF</text>
      <text x="186">${ms(tau)}</text>
      <text x="344">${volts(point).toFixed(6)}</text>
      <text x="474">${error.toFixed(3).replace('-', '−')}</text>
      <text x="635">${ms(crossing)}</text>
      <text x="782">${volts(final).toFixed(6)}</text>
    </g>`,
  )
  return `<svg xmlns="http://www.w3.org/2000/svg" width="812" height="534" viewBox="0 0 812 534" role="img" aria-labelledby="title desc">
  <title id="title">Lab 12 · When does A0 reach 63.2%?</title>
  <desc id="desc">A0 during the first 2.5 ms of each simulated charge. ${trials.map((t) => `${t.cap} µF: ${volts(t.point).toFixed(6)} V at ${ms(t.tau)} ms, first at or above the target at ${ms(t.crossing)} ms.`).join(' ')}</desc>
  <rect width="812" height="534" rx="14" fill="#172629"/>
  <rect x="16" y="56" width="780" height="270" rx="8" fill="#0f1b1d"/>
  <rect x="16" y="368" width="780" height="113" rx="8" fill="#0f1b1d"/>
  <g font-family="sans-serif" fill="#fff7e7">
    <text x="24" y="38" font-size="25" font-weight="bold" fill="#ffc378">Lab 12</text>
    <text x="130" y="38" font-size="25" font-weight="bold">When does A0 reach 63.2%?</text>
    <text x="788" y="37" text-anchor="end" font-size="18" fill="#c7dbd9">Uno · 1 kΩ · 5 V step</text>
    <g font-size="18" text-anchor="end" fill="#c7dbd9">
${[0, 1, 2, 4, 5].map((v) => `      <path d="M84 ${y(v)}H624" stroke="#374a4c"/><text x="73" y="${Number(y(v)) + 6}">${v} V</text>`).join('\n')}
      <path d="M84 ${y(target)}H624" stroke="#fff0d6" stroke-dasharray="7 5" stroke-width="1.5"/>
      <text x="73" y="${Number(y(target)) + 6}" fill="#fff0d6">63.2%</text>
    </g>
    <g font-size="18" text-anchor="middle" fill="#c7dbd9">
${[0, 0.5, 1, 1.5, 2, 2.5].map((n) => `      <path d="M${x(16000 * n)} 73V288" stroke="#374a4c"/><text x="${x(16000 * n)}" y="315">${n}</text>`).join('\n')}
      <text x="711" y="315">Time (ms)</text>
    </g>
${curves.join('\n')}
    <g font-size="18" text-anchor="end" fill="#c7dbd9">
      <text x="26" y="359" text-anchor="start">C1</text>
      <text x="186" y="359">τ (ms)</text>
      <text x="344" y="359">A0 at τ (V)</text>
      <text x="474" y="359">Error (mV)</text>
      <text x="635" y="359">Crossing (ms)</text>
      <text x="782" y="359">A0 at 5τ (V)</text>
    </g>
    <text x="24" y="516" font-size="19">Dots mark τ. The first sample at or above 3.160603 V comes 10 µs later.</text>
  </g>
  <g font-family="monospace" font-size="21" text-anchor="end" fill="#f5f5ed">
${table.join('\n')}
  </g>
</svg>
`
}

mkdirSync('build/charge', { recursive: true })
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
try {
  const p = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  p.setDefaultTimeout(20000)
  await p.goto(new URL('notebook/', site).href)
  await p.waitForFunction(() => !!navigator.serviceWorker.controller)
  await p.context().setOffline(true)
  await p.goto(new URL('?lab=12', site).href)
  const button = (name) => p.getByRole('button', { name, exact: true })
  for (const cap of presets) {
    await button(`${cap} µF`).click()
    await button('Step to τ').click()
    await button('+10 µs').click()
    await button('Step to 5τ').click()
    await button('Mark 5τ').waitFor()
    await button('Log point').click()
  }
  const saved = p.waitForEvent('download')
  await p.getByTitle('Export trace JSON').click()
  const raw = readFileSync(await (await saved).path())
  const trace = JSON.parse(raw)
  assert.equal(trace.clockHz, 16000000)
  assert.equal(trace.signalGap, false)
  const groups = []
  for (const row of trace.signals) {
    if (!groups.length || row.rewired) groups.push([])
    groups.at(-1).push(row)
  }
  assert.equal(groups.length, presets.length)
  const trials = groups.map((rows, i) => analyse(rows, presets[i]))
  const notes = await p.evaluate(() => localStorage.getItem('cb-note-1-11'))
  for (const t of trials) {
    for (const s of [t.point, t.final]) {
      assert.ok(notes.includes(`${volts(s).toFixed(6)} V`))
      assert.ok(notes.includes(`tick ${tick(s)}`))
    }
    assert.ok(notes.includes(`tick ${t.start + t.crossing}`))
  }
  writeFileSync('build/charge/rc-charge.json', raw)
  writeFileSync('docs/images/charging.svg', figure(trials))
} finally {
  await browser.close()
}
