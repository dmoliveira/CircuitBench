// Run with the production preview on port 4197. Reproduce both teaching
// figures from an offline bench, including the state immediately after an edit.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { chromium } from 'playwright'

const site = process.argv[2] ?? 'http://127.0.0.1:4197/'
const micro = (amps) => (amps * 1e6).toFixed(2)
const runs = [
  ['none', 'No R3', 0],
  ['10k', '10 kΩ', 10000],
  ['1k', '1 kΩ', 1000],
  ['47k', '47 kΩ', 47000],
  ['10M', '10 MΩ', 10000000],
]

// Hand-wired, independent of the example builder and the exported values.
function reference(load) {
  const deck = [
    'Loaded divider',
    'V1 plus 0 5',
    'R1 plus mid 10k',
    'R2 mid 0 10k',
    ...(load ? [`R3 mid 0 ${load}`] : []),
    '.control',
    'set numdgt=15',
    'op',
    'print v(mid) @r1[i] @r2[i]' + (load ? ' @r3[i]' : ''),
    'quit',
    '.endc',
    '.end',
    '',
  ]
  const output = execFileSync('ngspice', ['-b', '-n'], {
    input: deck.join('\n'),
    encoding: 'utf8',
    timeout: 4000,
  })
  return [...output.matchAll(/^(?:v\(mid\)|@r\d\[i\])\s*=\s*(\S+)/gim)].map((m) => +m[1])
}

function pair([bare, loaded]) {
  function diagram({ volts, source, lower, branch }, x) {
    const colour = branch ? '#ffc378' : '#92efd1'
    return `  <g transform="translate(${x} 68)">
    <rect width="382" height="312" rx="10" fill="#0f1b1d"/>
    <text x="19" y="34" font-size="22" font-weight="bold" fill="${colour}">${branch ? 'With R3' : 'Without R3'}</text>
    <text x="360" y="34" text-anchor="end" font-size="19" fill="#c7dbd9">${branch ? 'Two paths to ground' : 'One path to ground'}</text>
    <g stroke="#a5bcbe" stroke-width="3" fill="none">
      <path d="M87 64V269m-19 0h38m-32 7h26m-20 7h14"/>
      ${branch ? '<path d="M87 179H263V253H87"/><circle cx="87" cy="179" r="3" fill="#a5bcbe"/><circle cx="87" cy="253" r="3" fill="#a5bcbe"/>' : ''}
    </g>
    <g fill="#e4e8e6" text-anchor="middle" font-size="18">
      <circle cx="87" cy="64" r="5" fill="#ff9686"/>
      <text x="44" y="70" fill="#ffb3a7">5 V</text>
      <rect x="25" y="88" width="124" height="34" rx="5" fill="#454036" stroke="#eabb77"/>
      <text x="87" y="111">R1 · 10 kΩ</text>
      <text x="249" y="111" fill="#ffd397" font-family="monospace">↓ ${micro(source)} µA</text>
      <circle cx="87" cy="156" r="6" fill="#90d4ff"/>
      <text x="45" y="162" fill="#90d4ff">A0</text>
      <rect x="109" y="137" width="125" height="36" rx="5" fill="#163347"/>
      <text x="172" y="163" font-size="23" font-family="monospace" fill="#9cddff">${volts.toFixed(3)} V</text>
      <rect x="25" y="190" width="124" height="34" rx="5" fill="#454036" stroke="#eabb77"/>
      <text x="87" y="213">R2 · 10 kΩ</text>
      ${
        branch
          ? `<rect x="201" y="190" width="124" height="34" rx="5" fill="#454036" stroke="#eabb77"/>
      <text x="263" y="213">R3 · 10 kΩ</text>
      <text x="277" y="284" font-family="monospace" fill="#a1edda">${micro(lower)} µA each</text>`
          : `<text x="249" y="213" fill="#a1edda" font-family="monospace">↓ ${micro(lower)} µA</text>`
      }
      <text x="43" y="276">0 V</text>
    </g>
  </g>`
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="812" height="452" viewBox="0 0 812 452" role="img" aria-labelledby="title desc">
  <title id="title">Lab 05 · How R3 changes the voltage divider</title>
  <desc id="desc">A0 falls from ${bare.volts.toFixed(3)} to ${loaded.volts.toFixed(3)} V. R1 supplies ${micro(bare.source)}, then ${micro(loaded.source)} µA. Each of the two parallel returns carries ${micro(loaded.lower)} µA.</desc>
  <rect width="812" height="452" rx="14" fill="#172629"/>
  <g font-family="sans-serif" fill="#fff7e7">
    <text x="24" y="42" font-size="25" font-weight="bold" fill="#ffc378">Lab 05</text>
    <text x="130" y="42" font-size="25" font-weight="bold">Follow the current</text>
    <text x="788" y="41" font-size="18" text-anchor="end" fill="#c7dbd9">Uno · 5 V · simulation</text>
${diagram(bare, 16)}
${diagram(loaded, 414)}
    <text x="24" y="424" font-size="20">R3 lowers the resistance to ground. Why does R1 now supply more current?</text>
  </g>
</svg>
`
}

function sweep(rows) {
  const sorted = rows.toSorted((a, b) => (b.ohms || Infinity) - (a.ohms || Infinity))
  function bar(x, fraction, colour) {
    return `<rect x="${x}" y="-15" width="136" height="16" rx="3" fill="#34484b"/>
    <rect x="${x}" y="-15" width="${(fraction * 136).toFixed(2)}" height="16" rx="3" fill="${colour}"/>`
  }
  const lines = sorted.map(
    ({ label, volts, source, code }, i) =>
      `  <g transform="translate(0 ${136 + i * 55})">
    <text x="28" text-anchor="start">${label}</text>
    ${bar(148, volts / 2.5, '#91ceff')}
    <text x="411" fill="#91ceff">${volts.toFixed(6)}</text>
    ${bar(440, source / 0.0005, '#ffc378')}
    <text x="672" fill="#ffc378">${micro(source)}</text>
    <text x="782" fill="#92efd1">${code}</text>
  </g>`,
  )
  return `<svg xmlns="http://www.w3.org/2000/svg" width="812" height="462" viewBox="0 0 812 462" role="img" aria-labelledby="title desc">
  <title id="title">Lab 06 · Voltage falls as source current rises</title>
  <desc id="desc">${sorted.map((r) => `${r.label}: ${r.volts.toFixed(6)} V, ${micro(r.source)} µA, code ${r.code}.`).join(' ')}</desc>
  <rect width="812" height="462" rx="14" fill="#172629"/>
  <g font-family="sans-serif" fill="#fff7e7">
    <text x="24" y="42" font-size="25" font-weight="bold" fill="#ffc378">Lab 06</text>
    <text x="130" y="42" font-size="25" font-weight="bold">How much does a meter load A0?</text>
    <text x="788" y="41" font-size="18" text-anchor="end" fill="#c7dbd9">Uno · 5 V · simulation</text>
    <g font-size="19" fill="#c7dbd9">
      <text x="28" y="86">R3</text>
      <text x="148" y="86">0–2.5 V</text>
      <text x="411" y="86" text-anchor="end">A0 (V)</text>
      <text x="440" y="86">0–500 µA</text>
      <text x="672" y="86" text-anchor="end">R1 (µA)</text>
      <text x="782" y="86" text-anchor="end">ADC</text>
      <text x="24" y="411">R1 and R2 are both 10 kΩ. R3 represents a meter across R2.</text>
      <text x="24" y="440" fill="#ffc378">No load and 10 MΩ both round to 2.50 V. Why do the ADC codes differ?</text>
    </g>
  </g>
  <rect x="16" y="100" width="780" height="275" rx="8" fill="#0f1b1d"/>
  <g font-family="monospace" font-size="22" text-anchor="end" fill="#f6f6ed">
${lines.join('\n')}
  </g>
</svg>
`
}

mkdirSync('build/divider', { recursive: true })
const browser = await chromium.launch()
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  page.setDefaultTimeout(20000)
  await page.addInitScript(() => localStorage.setItem('cb-graphics-1', '2d'))
  await page.goto(new URL('notebook/', site).href)
  await page.waitForFunction(() => !!navigator.serviceWorker.controller)
  await page.context().setOffline(true)
  await page.goto(new URL('?lab=5', site).href)
  const button = (name) => page.getByRole('button', { name, exact: true })
  const panel = page.locator('.dividerGuide')
  async function capture(name) {
    const pending = page.waitForEvent('download')
    await page.getByTitle('Export trace JSON').click()
    const text = readFileSync(await (await pending).path(), 'utf8')
    writeFileSync(`build/divider/divider-${name}.json`, text)
    return JSON.parse(text)
  }
  await button('Half').click()
  let initial
  const rows = []
  const errors = []
  for (const [key, label, ohms] of runs) {
    if (ohms) {
      await button(key === '10k' ? 'Add R3' : label).click()
      await panel.getByText('Run for a new A0 sample.').waitFor()
      if (key === '10k') {
        const edited = await capture('edited')
        assert.equal(edited.endPs, initial.endPs)
        assert.deepEqual(edited.adc, initial.adc)
        assert.deepEqual(edited.serial, initial.serial)
        assert.ok(Math.abs(edited.signals.at(-1).values.A0 - 5 / 3) < 1e-12)
      }
      await button('Run').click()
    }
    await panel.getByText(/^ADC hold:/).waitFor()
    if (ohms) await button('Pause').click()
    await page.locator('.power', { hasText: 'Paused' }).waitFor()
    const trace = await capture(key === '10M' ? 'sweep' : key)
    initial ??= trace
    const last = trace.signals.at(-1)
    const { A0: volts, R1: source, R2: lower, R3: branch } = last.values
    assert.equal(last.values['I:A0'], 0)
    assert.equal(!!branch, !!ohms)
    assert.ok(Math.abs(source - lower - (branch ?? 0)) < 1e-12)
    const held = trace.adc.at(-1)
    assert.equal(held.pin, 'A0')
    assert.equal(held.voltage, volts)
    assert.equal(held.code, Math.floor((1024 * volts) / 5))
    assert.ok(BigInt(held.cycle) * 62500n > BigInt(last.tPs))
    assert.ok((await panel.innerText()).includes(`→ ${held.code} · tick ${held.cycle}`))
    const refs = reference(ohms)
    const data = [volts, source, lower, ...(ohms ? [branch] : [])]
    assert.equal(data.length, refs.length)
    const diff = data.map((n, i) => Math.abs(n - refs[i]))
    assert.ok(diff.every((err) => err < 1e-12))
    errors.push(diff)
    rows.push({ label, ohms, volts, source, lower, branch, code: held.code })
    console.log(label, volts.toFixed(6), 'V', micro(source), 'µA · ADC', held.code)
  }
  console.log(
    'ngspice max |ΔV|',
    Math.max(...errors.map((r) => r[0])),
    'max |ΔI|',
    Math.max(...errors.flatMap((r) => r.slice(1))),
  )
  writeFileSync('docs/images/divider.svg', pair(rows).replace(/^ +\n/gm, ''))
  writeFileSync('docs/images/divider-loads.svg', sweep(rows))
} finally {
  await browser.close()
}
