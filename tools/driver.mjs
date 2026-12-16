// Lab 19: export the same paused circuit with four probe orientations,
// then vary R1 without advancing the clock. Requires a production preview.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { chromium } from 'playwright'

const site = process.argv[2] ?? 'http://127.0.0.1:4197/'
const errors = { V: [], A: [] }
function reference(r, v) {
  // Hand-wire the high-side driver, red knee and slope in a separate solver.
  const deck = [
    'Lab 19: loaded high output',
    'Vs src 0 5',
    'Rd src pad 25',
    `R1 pad led ${r}`,
    'Bred led 0 i=max(0,(v(led)-2)/10)',
    '.control',
    'set numdgt=15',
    'op',
    'print v(pad) v(led) @rd[i] @r1[i]',
    'quit',
    '.endc',
    '.end',
    '',
  ]
  const out = execFileSync('ngspice', ['-n', '-b'], {
    input: deck.join('\n'),
    encoding: 'utf8',
    timeout: 4000,
  })
  const [pad, led, supplied, amps] = [...out.matchAll(/^(?:v\(\w+\)|@\w+\[i\])\s*=\s*(\S+)/gim)].map(
    (m) => +m[1],
  )
  errors.V.push(Math.abs(v.D8 - pad), Math.abs(v.e21 - led), Math.abs(v.b15 - v.b21 - (pad - led)))
  errors.A.push(Math.abs(v['I:D8'] + supplied), Math.abs(v.R1 - amps), Math.abs(v.RGB1 - amps))
  assert.ok(Math.max(...errors.V) < 1e-9 && Math.max(...errors.A) < 1e-12)
}

async function figure(page, pictures, rows) {
  const data = await page.evaluate(
    async ({ pictures, rows }) => {
      const canvas = document.createElement('canvas')
      canvas.width = 1624
      canvas.height = 1072
      const g = canvas.getContext('2d')
      g.scale(2, 2)
      function box(x, y, width, height, colour) {
        g.fillStyle = colour
        g.beginPath()
        g.roundRect(x, y, width, height, 10)
        g.fill()
      }
      function text(value, x, y, size, colour, align = 'left', mono = false) {
        g.fillStyle = colour
        g.font = mono ? `500 ${size}px "IBM Plex Mono"` : `650 ${size}px "Inter Variable"`
        g.textAlign = align
        g.fillText(value, x, y)
      }
      const pale = '#fff7e7',
        gold = '#ffc477',
        mint = '#8deacb',
        grey = '#c2d4d5'
      box(0, 0, 812, 536, '#172629')
      text('Lab 19', 24, 40, 25, gold)
      text('What changes when the leads swap?', 128, 40, 25, pale)
      text('Uno · 5 V', 785, 39, 18, grey, 'right')
      for (const [i, { image, pin, ref, drop }] of pictures.entries()) {
        const x = 16 + 396 * i
        const img = new Image()
        img.src = `data:image/png;base64,${image}`
        await img.decode()
        g.save()
        box(x, 62, 384, 198, '#0f1b1d')
        g.clip()
        g.drawImage(img, x, 62, 384, 156)
        g.restore()
        text(`CH1 · ${pin} − ${ref}`, x + 14, 246, 20, pale)
        text(`${drop.toFixed(3).replace('-', '−')} V`, x + 370, 246, 22, gold, 'right', true)
      }
      text(
        `Same current: ${(rows[0].current * 1000).toFixed(3)} mA from D8 through R1. Only the voltage sign changes.`,
        24,
        291,
        18,
        grey,
      )
      box(16, 312, 780, 162, '#0f1b1d')
      const right = [128, 266, 401, 590, 771]
      const headings = ['R1', 'CH1 (V)', 'CH2 (V)', 'Scope digits', 'Full precision']
      headings.forEach((label, i) => text(label, right[i], 342, 18, grey, 'right'))
      rows
        .sort((a, b) => a.r - b.r)
        .forEach(({ r, a, b, rounded, ohms }, i) => {
          const row = [
            `${r} Ω`,
            a.toFixed(3),
            b.toFixed(3),
            `${rounded.toFixed(2)} Ω`,
            `${ohms.toFixed(2)} Ω`,
          ]
          row.forEach((value, j) =>
            text(
              value,
              right[j],
              380 + i * 37,
              21,
              [pale, gold, '#8cd4fc', pale, mint][j],
              'right',
              true,
            ),
          )
        })
      text(
        'Original leads: CH1 = b15 − b21, CH2 = 5V − D8. Estimate Rout = R1 × CH2 / CH1.',
        24,
        511,
        18,
        pale,
      )
      return canvas.toDataURL('image/webp', 0.84).split(',')[1]
    },
    { pictures, rows },
  )
  writeFileSync('docs/images/driver.webp', Buffer.from(data, 'base64'))
}

mkdirSync('build/driver', { recursive: true })
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 })
  page.setDefaultTimeout(20000)
  await page.goto(new URL('notebook/', site).href)
  await page.waitForFunction(() => !!navigator.serviceWorker.controller)
  await page.context().setOffline(true)
  await page.goto(new URL('?lab=19', site).href)
  await page.locator('[data-graphics="3d"]').waitFor()
  const button = (name) => page.getByRole('button', { name, exact: true })
  const snapshots = []
  const loads = []
  async function save(name, r) {
    const file = page.waitForEvent('download')
    await page.getByTitle('Export trace JSON').click()
    const raw = readFileSync(await (await file).path())
    const trace = JSON.parse(raw)
    writeFileSync(`build/driver/driver-${name}.json`, raw)
    const { values: v } = trace.signals.at(-1)
    const [a, b] = trace.scope.probes.map(({ pin, reference }) => v[pin] - v[reference])
    if (!r) {
      assert.ok(Math.abs(v.R1) < 1e-12)
      assert.ok(await button('Log driver').isDisabled())
      return
    }
    const ohms = Math.abs((r * b) / a)
    const rounded = Math.abs((r * Number(b.toFixed(3))) / Number(a.toFixed(3)))
    assert.ok(Math.abs(ohms - 25) < 1e-9)
    assert.deepEqual(await page.locator('.driverAnswer strong').allTextContents(), [
      `${rounded.toFixed(2)} Ω`,
      `${ohms.toFixed(2)} Ω`,
    ])
    const [first] = trace.scope.probes
    if (name === 'normal' || name === 'swap1') {
      await page.mouse.move(0, 0)
      const leads = page.locator('.probeTip text')
      assert.deepEqual(await leads.allTextContents(), [`+ ${first.pin}`, `− ${first.reference}`])
      const { x, y, width, height } = await page.locator('circle[data-id="R1"]').boundingBox()
      const clip = {
        x: Math.round(x + width / 2 - 192),
        y: Math.round(y + height / 2 - 78),
        width: 384,
        height: 156,
      }
      const image = (await page.screenshot({ clip })).toString('base64')
      snapshots.push({ image, pin: first.pin, ref: first.reference, drop: a })
    }
    if (a > 0 && b > 0) {
      reference(r, v)
      loads.push({ r, a, b, ohms, rounded, current: v.R1 })
    }
    console.log(
      name,
      trace.endPs / 62500,
      a.toFixed(6),
      b.toFixed(6),
      rounded.toFixed(2),
      ohms.toFixed(2),
    )
    return trace
  }
  await page.getByTitle('Step 1 ms').click()
  await page.locator('.driverAnswer', { hasText: 'D8 is low' }).waitFor()
  await save('low')
  await page.locator('.guide').getByRole('switch', { name: 'DS1.1' }).click()
  await page.getByTitle('Step 1 ms').click()
  await page.locator('.driverAnswer', { hasText: '24.84 Ω' }).waitFor()
  await button('Mark CH1 leads').click()
  await page.evaluate(() => document.fonts.ready)
  const first = await save('normal', 1000)
  for (const [channel, name] of [
    [1, 'swap1'],
    [2, 'both'],
    [1, 'swap2'],
  ]) {
    await button(`Swap CH${channel} leads`).click()
    const trial = await save(name, 1000)
    assert.equal(trial.endPs, first.endPs)
    assert.deepEqual(trial.signals, first.signals)
  }
  await button('Reset leads').click()
  for (const [r, name] of [
    [2000, '2 kΩ'],
    [470, '470 Ω'],
  ]) {
    await button(name).click()
    await page.locator('.driverAnswer', { hasText: '25.00 Ω' }).waitFor()
    const trial = await save(r, r)
    assert.equal(trial.endPs, first.endPs)
    assert.equal(trial.signals.at(-1).rewired, true)
  }
  await button('Schematic').click()
  await page.getByRole('button', { name: /W10 · GND/ }).click()
  await button('Disconnect wire').click()
  await page.locator('.driverAnswer', { hasText: 'No current' }).waitFor()
  await save('open')
  for (const [unit, diffs] of Object.entries(errors))
    console.log(
      diffs.length,
      'ngspice comparisons · maximum absolute difference',
      Math.max(...diffs),
      unit,
    )
  await figure(page, snapshots, loads)
} finally {
  await browser.close()
}
