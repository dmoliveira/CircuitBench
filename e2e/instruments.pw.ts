import { expect, test, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'

async function download(page: Page, title: string) {
  const file = page.waitForEvent('download')
  await page.getByTitle(title).click()
  return readFileSync(await (await file).path(), 'utf8')
}

test('a firmware print points to the simultaneous GPIO levels at the exact callback tick', async ({
  page,
}) => {
  await page.goto('./?lab=1')
  await page.getByLabel('Time per division').selectOption('0.001')
  await page.getByTitle('Serial monitor').click()
  await page.locator('.run').click()
  const text = page.locator('.terminal pre')
  await expect(text).toContainText('UP')
  await page.keyboard.down('Space')
  await expect(text).toContainText('DOWN')
  await page.keyboard.up('Space')
  await expect(text).toHaveText('READY UP DOWN UP')
  await page.locator('.run').click()
  await expect(page.locator('.power')).toHaveText('Paused')
  await page.getByRole('button', { name: 'Timing' }).click()
  const list = page.getByRole('listbox', { name: 'Transmit callbacks' })
  await list.press('Home')
  await list.getByRole('option', { name: /Byte 12, .*hex 44, decimal 68, D/ }).click()
  await page.getByRole('button', { name: 'Mark selected byte on scope' }).click()
  await expect(page.locator('.cursor')).toContainText('D2 0.000 V')
  await expect(page.locator('.cursor')).toContainText('D8 4.928 V')
  const trace = JSON.parse(await download(page, 'Export trace JSON'))
  expect(trace.serial[11].byte).toBe(68)
  expect(trace.scope.cursorPs).toEqual([String(trace.serial[11].cycle * 62500)])
  expect(trace.signals.at(-1).bits.D8).toBe(0)
})

test.describe('touch serial monitor', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })
  test('lab 21 distinguishes startup backlog from a prompt write and zooms the same two ticks', async ({
    page,
  }) => {
    await page.goto('./?lab=21')
    const step = page.getByTitle('Step 1 ms')
    const toggle = page.getByRole('switch', { name: 'S1', exact: true })
    const cursor = page.locator('.cursor')
    for (const steps of [1, 12]) {
      if (steps === 12) {
        await page.getByTitle('Reset and power off').tap()
        await expect(page.locator('.power')).toHaveText('Power off')
        await page.getByTitle('Serial monitor').tap()
      }
      for (let i = 0; i < steps; i++) await step.tap()
      await expect(page.locator('.power')).toHaveText('Paused')
      await toggle.tap()
      await expect(toggle).toBeChecked()
      await step.tap()
      await toggle.tap()
      await expect(toggle).not.toBeChecked()
      await page.locator('.run').tap()
      await expect(page.locator('.terminal pre')).toHaveText('READY UP DOWN UP')
      await page.locator('.run').tap()
      await page.locator('.terminal pre').getByRole('button', { name: 'DOWN' }).tap()
      await expect(
        page.getByRole('listbox').getByRole('option', { selected: true }),
      ).toHaveAccessibleName(/Byte 12, .*hex 44,/)
      await page.getByRole('button', { name: 'Mark selected byte on scope' }).tap()
      await expect(cursor).toContainText(steps === 1 ? 'D8 0.000 V' : 'D8 4.928 V')
      await page.getByTitle('Measure from previous rising edge of D8').tap()
      await expect(cursor).toContainText(steps === 1 ? 'Δt 10.592 ms' : 'Δt 9.00 µs')
      await page.getByRole('button', { name: 'Log reading' }).tap()
    }
    const before = JSON.parse(await download(page, 'Export trace JSON'))
    await page.getByTitle('Zoom to cursors').tap()
    const div = page.getByLabel('Time per division')
    await expect(div).toHaveValue('0.001')
    await expect(cursor).toContainText('Δt 9.00 µs')
    const zoom = JSON.parse(await download(page, 'Export trace JSON'))
    expect(zoom.scope.spanPs).toBe('10000000')
    expect(zoom.scope.cursorPs).toEqual(before.scope.cursorPs)
    const [a, b] = zoom.scope.cursorPs.map(Number)
    expect(b).toBe(zoom.serial[11].cycle * 62500)
    expect(b - a).toBe(9e6)
    expect(Number(zoom.scope.startPs)).toBeLessThan(a)
    expect(Number(zoom.scope.endPs)).toBeGreaterThan(b)
    await page.getByTitle('Restore timebase').tap()
    await expect(div).toHaveValue('2')
    await page.getByTitle('Lab notebook').tap()
    await expect(page.getByLabel('Lab notes')).toHaveValue(/Δt 10.592 ms[\s\S]*Δt 9.00 µs/)
  })
  test('Echo queues UTF-8 while paused, separates CR and LF and logs both line and byte time', async ({
    page,
  }) => {
    await page.goto('./?lab=13')
    const send = page.getByRole('button', { name: 'Send', exact: true })
    const log = page.getByRole('button', { name: 'Log reading' })
    const input = page.getByLabel('Serial input')
    await input.fill('héllo')
    await page.getByLabel('Line ending').selectOption('\r\n')
    await expect(send).toBeDisabled()
    await page.getByTitle('Step 1 ms').tap()
    await expect(page.locator('.portStatus')).toHaveText('9615 baud · 8N1')
    await send.tap()
    await expect(page.getByRole('status').filter({ hasText: '8 B queued' })).toBeVisible()
    await expect(log).toBeDisabled()
    await page.locator('.run').tap()
    await expect(log).toBeEnabled()
    await page.locator('.run').tap()
    await expect(page.locator('.power')).toHaveText('Paused')
    const output = page.locator('.terminal pre')
    expect(await output.textContent()).toBe('héllo\r\n')
    await log.tap()
    await page.getByRole('button', { name: 'Hex', exact: true }).tap()
    await expect(output).toHaveText('68 c3 a9 6c 6c 6f 0d 0a')
    await page.getByRole('button', { name: 'Timing' }).tap()
    const list = page.getByRole('listbox')
    await list.press('ArrowUp')
    await expect(list.getByRole('option', { selected: true })).toHaveAccessibleName(
      /Byte 7, .*hex 0d, decimal 13, CR/,
    )
    await page.getByTitle('Expand instruments').tap()
    const frame = page.getByRole('group', { name: 'Reconstructed 8N1 frame for 0x0d' })
    await expect(frame).toContainText('104 µs/bit · 1040 µs')
    await frame.getByRole('button', { name: /D0 1,/ }).tap()
    await expect(frame).toContainText('Data 0 · weight 1 · HIGH')
    await page.keyboard.press('ArrowRight')
    await expect(frame).toContainText('Data 1 · weight 2 · LOW')
    await expect(frame).toContainText('+208 → +312 µs')
    await log.tap()
    const csv = (await download(page, 'Export serial CSV')).trim().split('\r\n')
    const trace = JSON.parse(await download(page, 'Export trace JSON'))
    expect(trace.serialMeta.portAtEnd).toMatchObject({ format: '8N1', frameCycles: 16640, pending: 0 })
    expect(trace.serialMeta.dropped).toBe(0)
    const bytes = Buffer.from('héllo\r\n')
    expect(csv).toHaveLength(bytes.length + 1)
    for (const [i, byte] of bytes.entries()) {
      const { cycle } = trace.serial[i]
      const delta = i ? (cycle - trace.serial[i - 1].cycle) / 16 : ''
      expect(csv[i + 1]).toBe(
        `${i + 1},${cycle},${cycle / 16000},${delta},${byte},0x${byte.toString(16).padStart(2, '0')}`,
      )
    }
    await page.getByTitle('Lab notebook').tap()
    const notes = await page.getByLabel('Lab notes').inputValue()
    expect(notes).toContain(`[${trace.serial[7].cycle / 16000} ms] TX line · "héllo" · CRLF`)
    expect(notes).toContain(`[${trace.serial[6].cycle / 16000} ms] TX #7 · 0x0d (13) CR · Δ`)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390)
  })
})

test('a disconnected input reports its fallback in ADC, Serial, diagnostics and raw exports', async ({
  page,
}) => {
  await page.goto('./?lab=7')
  await page.getByTitle('Step 1 ms').click()
  await page.getByRole('button', { name: 'Schematic' }).click()
  await expect(page.locator('.schematic svg')).toContainText('5V')
  await expect(page.locator('.schematic svg')).not.toContainText('IOREF')
  await page.getByRole('button', { name: /W3 · A0/ }).click()
  await page.getByRole('button', { name: 'Disconnect wire' }).click()
  await page.getByTitle('ADC samples').click()
  await page.locator('.run').click()
  await expect(page.locator('.adcResult')).toContainText('Floating')
  await page.locator('.run').click()
  await expect(page.locator('.power')).toHaveText('Paused')
  await expect(page.locator('.adcResult')).toContainText('512fallback')
  const trace = JSON.parse(await download(page, 'Export trace JSON'))
  expect(trace.adc[0]).toMatchObject({ voltage: 2.5, code: 512 })
  expect(trace.adc.at(-1)).toMatchObject({ voltage: null, code: 512 })
  const csv = await download(page, 'Export ADC CSV')
  expect(csv.trim().split('\r\n').at(-1)).toMatch(/,5,,512,1$/)
  await page.getByLabel('ADC sample number').press('Home')
  await expect(page.locator('.adcResult')).toContainText('2.500000 V')
  await page.getByRole('button', { name: 'Latest' }).click()
  await expect(page.locator('.adcResult')).toContainText('Floating')
  await page.getByTitle('Serial monitor').click()
  await expect(page.locator('.serialGap')).toContainText('A0 floating · ADC fallback 512')
  await page.getByTitle('Diagnostics').click()
  await expect(page.locator('.diagnostics')).toContainText('Firmware received held code 512')
  await page.getByTitle('Undo').click()
  await expect(page.getByRole('button', { name: /W3 · A0/ })).toBeVisible()
  await page.locator('.run').click()
  await expect(page.locator('.diagnostics')).not.toContainText('held code')
})

test('PWM readout marks complete cycles and high times on the same edges exported to JSON', async ({
  page,
}) => {
  await page.goto('./?lab=11')
  const run = page.locator('.run')
  const auto = page.locator('.measurements')
  const cursor = page.locator('.cursor')
  await run.click()
  await expect(auto).toContainText('50.2%')
  await run.click()
  await expect(page.locator('.power')).toHaveText('Paused')
  await expect(auto).toContainText(/490\.[123] Hz/)
  await page.getByTitle('Mark one period').click()
  await expect(cursor).toContainText('Δt 2.040 ms')
  await page.keyboard.press('Escape')
  await page.getByTitle('Mark high time').click()
  await expect(cursor).toContainText('Δt 1.024 ms')
  await expect(cursor).toContainText('ΔD9 -4.928 V')
  const trace = JSON.parse(await download(page, 'Export trace JSON'))
  const [a, b] = trace.scope.cursorPs
  const states = new Map(
    trace.signals.map((s: { tPs: string; bits: { D9: number } }) => [s.tPs, s.bits.D9]),
  )
  expect([states.get(a), states.get(b)]).toEqual([1, 0])
  expect(Math.abs((Number(b) - Number(a)) / 62500 - 16384)).toBeLessThan(6)
  await page.getByTitle('Clear cursors').click()
  await page.getByTitle('Expand instruments').click()
  await page.getByLabel('Channel 1 reference').selectOption('5V')
  await page.getByLabel('Measure channel').selectOption('0')
  await expect(auto).toContainText('-2.500 V')
  await page.getByLabel('Channel 1 reference').selectOption('A1')
  await expect(auto).toContainText('Floating')
})

test('a falling contact and a rising firmware output each stop once, and all eight logic lanes export', async ({
  page,
}) => {
  await page.goto('./?lab=17')
  await page.getByTitle('Logic analyser').click()
  await page.getByTitle('Expand instruments').click()
  await page.getByLabel('Channel 1', { exact: true }).selectOption('D8')
  await page.getByLabel('Channel 2', { exact: true }).selectOption('D2')
  await page.getByLabel('Channel 8', { exact: true }).selectOption('a15')
  await page.locator('.run').click()
  await expect(page.locator('.readouts')).toContainText('5.00')
  await page.getByTitle(/Trigger edge: rising/).click()
  await page.getByTitle(/Pause on the next falling/).click()
  await page.getByRole('switch', { name: 'DS1 switch 1 on bench' }).click()
  await expect(page.locator('.power')).toHaveText('Paused')
  await expect(page.locator('.caught')).toHaveText('D2 caught')
  await expect(page.locator('.readouts')).toContainText('0.000 mA')
  await page.getByLabel('Channel 2', { exact: true }).selectOption('D8')
  await page.getByLabel('Channel 1', { exact: true }).selectOption('D2')
  await page.getByTitle(/Trigger edge: falling/).click()
  await page.getByTitle(/Pause on the next rising/).click()
  await page.locator('.run').click()
  await expect(page.locator('.caught')).toHaveText('D8 caught')
  await expect(page.locator('.readouts')).toContainText('2.899')
  const vcd = await download(page, 'Export VCD')
  expect(vcd.match(/\$var wire/g)).toHaveLength(8)
  expect(vcd).toContain('a15 $end')
  expect(vcd).toMatch(/0!\n[\s\S]*#\d+\n1"/)
  await page.locator('.run').click()
  await expect(page.locator('.power')).toHaveText('Running')
  await expect(page.locator('.trigger')).toContainText('D8 trigger')
})

test('the GPIO driver lesson recovers the unrounded output resistance from two differential probes', async ({
  page,
}) => {
  await page.goto('./?lab=19')
  await page.locator('.run').click()
  await page.getByRole('switch', { name: 'DS1 switch 1 on bench' }).click()
  await expect(page.locator('.readouts')).toContainText('2.899')
  await page.locator('.run').click()
  await expect(page.locator('.power')).toHaveText('Paused')
  await page.locator('.scopeGrid').press('End')
  await expect(page.locator('.cursor')).toContainText('b15−b21 2.899 V')
  await expect(page.locator('.cursor')).toContainText('5V−D8 0.072 V')
  const trace = JSON.parse(await download(page, 'Export trace JSON'))
  const values = trace.signals.at(-1).values
  const [v1, v2] = trace.scope.probes.map(
    (p: { pin: string; reference: string }) => values[p.pin] - values[p.reference],
  )
  expect((1000 * v2) / v1).toBeCloseTo(25, 9)
  await page.getByLabel('Channel 1', { exact: true }).selectOption('b21')
  await page.getByLabel('Channel 1 reference').selectOption('b15')
  await expect(page.locator('.cursor')).toContainText('b21−b15 -2.899 V')
})

test.describe('touch oscilloscope', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })
  test('lab 23 measures one PWM cycle, changes the filter and fits the smaller ripple', async ({
    page,
  }) => {
    await page.goto('./?lab=23')
    const toggle = page.getByRole('switch', { name: 'S1', exact: true })
    const run = page.locator('.run')
    const stats = page.getByRole('group', { name: 'Voltages between cursors' })
    const output = stats.locator(':scope > div').last()
    await expect(toggle).toBeChecked()
    for (const closed of [true, false]) {
      if (!closed) {
        await page.getByTitle('Clear cursors').tap()
        await toggle.tap()
        await expect(toggle).not.toBeChecked()
      }
      const previous = parseFloat(await page.locator('.timer').innerText())
      await run.tap()
      await page.waitForFunction(
        (t) => parseFloat(document.querySelector('.timer')!.textContent!) > t + 0.12,
        previous,
      )
      await run.tap()
      await expect(page.locator('.power')).toHaveText('Paused')
      await page.getByTitle('Mark one period').tap()
      // Instruction-boundary jitter moves some full periods across a 1 mV rounding boundary.
      await expect(output).toContainText(/Mean 2\.5(?:09|10) V/)
      await expect(output).toContainText(closed ? /Vpp 2\.29[12] V/ : 'Vpp 0.254 V')
      await expect(output).toContainText(closed ? /RMS 2\.60[01] V/ : 'RMS 2.511 V')
      await page.getByRole('button', { name: 'Log reading' }).tap()
    }
    const original = JSON.parse(await download(page, 'Export trace JSON'))
    await page.getByTitle('Fit A1 vertically').tap()
    await expect(page.locator('.scopeGrid')).toContainText('2.35 V')
    await page.getByTitle('Zoom to cursors').tap()
    const fitted = JSON.parse(await download(page, 'Export trace JSON'))
    expect(fitted.scope.cursorPs).toEqual(original.scope.cursorPs)
    expect(fitted.scope.interval).toEqual(original.scope.interval)
    expect(fitted.scope.interval.channels[1].peakToPeak).toBeCloseTo(0.254, 3)
    await page.getByTitle('Restore A1 scale').tap()
    await expect(page.locator('.scopeGrid')).not.toContainText('2.35 V')
    await page.getByTitle('Lab notebook').tap()
    await expect(page.getByLabel('Lab notes')).toHaveValue(
      /A1 · Mean 2\.5(?:09|10) V · Vpp 2\.29[12] V[\s\S]*A1 · Mean 2\.510 V · Vpp 0\.254 V/,
    )
  })
  test('lab 22 links an ADC word, its hold and the later conversion result to a single RC step', async ({
    page,
  }) => {
    await page.goto('./?lab=22')
    const step = page.getByTitle('Step 1 ms')
    await step.tap()
    await expect(page.locator('.adcResult')).toContainText('0.917587 V')
    await expect(page.locator('.adcBin')).toContainText('Bin 187')
    await page.getByRole('button', { name: 'Bit 7: 1, weight 128' }).tap()
    await expect(page.locator('.adcBin')).toContainText('1 × 128 = 128 counts')
    await page.getByRole('button', { name: 'Log reading' }).tap()
    await page.getByTitle('Expand instruments').tap()
    await expect(page.getByRole('img', { name: /sample in bin 187/ })).toBeVisible()
    await page.getByRole('button', { name: 'Mark hold' }).tap()
    const cursor = page.locator('.cursor')
    await expect(cursor).toContainText('A 203.75 µs')
    await expect(cursor).toContainText('A0 0.918 V')
    await page.getByTitle('ADC samples').tap()
    await page.getByRole('button', { name: 'Hold → ready' }).tap()
    await expect(cursor).toContainText('Δt 91.94 µs')
    await expect(cursor).toContainText('ΔA0 0.357 V')
    const trace = JSON.parse(await download(page, 'Export trace JSON'))
    const [s] = trace.adc
    expect(trace.scope.cursorPs).toEqual([s.cycle, s.ready].map((n) => String(n * 62500)))
    expect(s.code).toBe(Math.floor((s.voltage * 1024) / s.reference))
    expect(s.code).toBe(187)
    expect(trace.serial[0].cycle).toBeGreaterThan(s.ready)
    await page.getByTitle('Serial monitor').tap()
    for (let i = 0; i < 4; i++) await step.tap()
    await expect(page.locator('.terminal pre')).toHaveText('187')
    await page.getByTitle('Lab notebook').tap()
    await expect(page.getByLabel('Lab notes')).toHaveValue(
      /\[0\.20375 ms\] ADC A0 · 0\.917587 V → 187 .*ready at 0\.2956875 ms/,
    )
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390)
  })
  test('a 1 ms RC step has a readable endpoint and no invented future voltage', async ({ page }) => {
    await page.goto('./?lab=12')
    await page.getByTitle('Step 1 ms').tap()
    await expect(page.locator('.measurements')).toContainText('3.151 V')
    const grid = page.getByRole('group', { name: 'Trace cursors' })
    const { x, y, width, height } = (await grid.boundingBox())!
    const cursor = page.locator('.cursor')
    await page.touchscreen.tap(x + 0.2 * width, y + height / 2)
    await expect(cursor).toContainText('A 1.000 ms')
    await expect(cursor).toContainText('A0 3.151 V')
    await page.touchscreen.tap(x + 0.6 * width, y + height / 2)
    await expect(cursor).toContainText('ΔA0 —')
    await page.getByRole('button', { name: 'Log reading' }).tap()
    await page.getByTitle('Lab notebook').tap()
    await expect(page.getByLabel('Lab notes')).toHaveValue(
      /A \[1 ms\] A0 3\.151 V.*\nB \[3 ms\] Not recorded/,
    )
    await page.getByRole('button', { name: 'Back to lab' }).tap()
    await grid.press('Escape')
    await grid.press('Home')
    await grid.press('Enter')
    await grid.press('End')
    await expect(cursor).toContainText('Δt 1.000 ms')
    await expect(cursor).toContainText('ΔA0 3.151 V')
    await page.getByTitle('Clear cursors').tap()
    await page.getByTitle('Expand instruments').tap()
    await page.getByLabel('Channel 1 reference').selectOption('5V')
    await grid.press('End')
    await expect(cursor).toContainText('A0−5V -1.849 V')
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390)
  })
})
