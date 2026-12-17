import { outputOhms } from '../electrical'
import { intervalStats, measure, readAt, series, windowAt, type Pulse } from '../instruments/measurement'
import { inputSetting, type Frame } from '../runtime/frame'
import type { Circuit, Topology } from '../topology'
import { between } from './midpoint'

const ms = 16000
const period = 510 * 64 // Dial.hex, phase-correct Timer1
const tolerance = 0.002 // V, includes instruction-boundary and integration jitter

export function filterPath(c: Circuit, t: Topology) {
  if (c.board !== 'uno' || c.parts.length !== 5 || c.wires.length !== 8) return
  const pins = ['5V', 'GND', 'D9', 'A0', 'A1']
  if (t.headers.some(({ id, strip }) => t.used.has(id) && !pins.includes(strip))) return
  const dial = c.parts.find((p) => p.id === 'RV1' && p.kind === 'pot')
  if (!dial || dial.pins.some((id, i) => t.net(id) !== t.net(['5V', 'A0', 'GND'][i]))) return
  const first = c.parts.find((p) => p.id === 'R1')
  const mid = first?.pins.find((pin) => t.net(pin) !== t.net('D9'))
  if (!mid || new Set([...pins, mid].map(t.net)).size !== 6) return
  const part = between(c, t)
  const r1 = part('R1', 'D9', mid)
  const r2 = part('R2', mid, 'A1')
  const capacitor = part('C1', 'A1', 'GND', 'capacitor')
  const contact = part('S1', mid, 'A1', 'toggle')
  if (!r1 || !r2 || !capacitor || !contact) return
  return { dial, r1: r1.part, r2: r2.part, capacitor: capacitor.part, contact: contact.part }
}
type FilterPath = NonNullable<ReturnType<typeof filterPath>>

function filterSetup({ dial, r1, r2, capacitor, contact }: FilterPath, f: Frame) {
  const closed = !!inputSetting(contact, f)
  const wiper = inputSetting(dial, f) ?? 50
  const tail = closed ? 1 / (1 / r2.value + 1 / contact.value) : r2.value
  const tau = 16 * (outputOhms + r1.value + tail) * capacitor.value
  // S1 bypasses R2 but does not change A0. A new dial position, however,
  // can wait a whole pass through delay(50) before changing the pulse width.
  const latest = f.adc.at(-1)
  const sample =
    latest?.pin === 'A0' && latest.voltage != null && latest.voltage === f.reading.volts.A0
      ? latest
      : undefined
  const budget = (10 * tau) / ms + 12 + (f.cycle && !sample ? 55 : 0)
  const runMs = Math.min(200, Math.ceil(budget / 5) * 5)
  return { closed, wiper, tau, sample, runMs }
}
type FilterSetup = ReturnType<typeof filterSetup>

// Continuous steady state of a 0/5 V source. This is a prediction from
// Dial's compare word, independent of the recorded A1 levels.
export function filterModel({ tau, sample }: FilterSetup) {
  if (!sample) return
  const duty = Math.floor(sample.code / 4) / 255
  const charge = -Math.expm1((-period * duty) / tau)
  const discharge = -Math.expm1((-period * (1 - duty)) / tau)
  const ripple = (5 * charge * discharge) / -Math.expm1(-period / tau)
  return { mean: 5 * duty, ripple }
}

export type FilterReading = {
  closed: boolean
  wiper: number
  code: number
  pulse: Pulse
  mean: number
  peakToPeak: number
  rms: number
  drift: number
  fit?: { up: number; down: number }
}

// Only a measured D9 rise → fall → rise defines a period. The firmware
// settings can reject a pulse from an older dial value, never manufacture one.
function matches(p: Pulse, compare: number) {
  return Math.abs(p.next - p.rise - period) <= 6 && Math.abs(p.fall - p.rise - compare * 128) <= 6
}

function filterCheck(
  { closed, wiper, sample, tau }: FilterSetup,
  f: Frame,
): { reason?: string; reading?: FilterReading } {
  if (f.error) return { reason: 'Simulation stopped. Retry Run.' }
  if (!f.cycle) return { reason: 'Will opening S1 change the average, the ripple or both?' }
  if (!f.paused) return { reason: 'Capturing D9 and A1. Pause to check settling.' }
  if (f.drive.A0 !== 'Z' || f.drive.A1 !== 'Z' || f.reading.volts.A1 == null)
    return { reason: 'Check the A0 and A1 inputs.' }
  if (!sample) return { reason: 'Waiting for the sketch to sample A0. This can take 50 ms.' }
  const compare = Math.floor(sample.code / 4)
  if (!compare || compare === 255)
    return { reason: 'This setting requests a constant level. Try 25%, 50% or 75% for pulses.' }
  if (f.cycle - f.changeTick < 2 * period)
    return { reason: 'Too soon. Need two complete D9 periods after the change.' }

  // Use the first conversion of the uninterrupted run of matching samples.
  // Later identical holds must not restart the wait every 50 ms. Even if
  // the onset has scrolled away, the ADC history and changeTick survive.
  let ready = sample.ready
  for (let i = f.adc.length - 2; i >= 0; i--) {
    const earlier = f.adc[i]
    if (earlier.pin !== 'A0' || earlier.code !== sample.code || earlier.voltage !== sample.voltage) break
    ready = earlier.ready
  }
  // A very slow filter can outlive the ADC ring. If the start of the run
  // has expired, use Dial's conservative polling allowance from the last
  // change instead of moving the settling deadline at every eviction.
  if (f.adcDropped && 'ready' in f.adc[0] && ready === f.adc[0].ready)
    ready = Math.min(ready, f.changeTick + 55 * ms)
  // Allow two periods for the write and timer phase after a conversion.
  const after = Math.max(f.changeTick, ready + 2 * period) + 10 * tau
  const remaining = Math.ceil((after + 2 * period - f.cycle) / ms)
  const settling = {
    reason:
      remaining > 200
        ? `Still settling. About ${remaining} ms left. Run longer or reduce R or C.`
        : 'Still settling. Allow 10τ, then compare two full periods.',
  }
  if (f.cycle < after + 2 * period - 12) return settling
  const w = windowAt(f.cycle, 10 * ms)
  const clock = series(f.trace, w, { pin: 'D9' })
  const pulse = measure(clock, w).pulse
  const previous =
    pulse &&
    measure(
      clock.filter((p) => p.cycle <= pulse.rise),
      { ...w, end: pulse.rise },
    ).pulse
  if (
    !pulse ||
    !previous ||
    previous.next !== pulse.rise ||
    !matches(pulse, compare) ||
    !matches(previous, compare)
  )
    return { reason: 'Need two matching D9 periods. Check the dial and run longer.' }
  if (previous.rise < after) return settling

  const output = series(f.trace, w, { pin: 'A1', reference: 'GND' })
  const stats = (p: Pulse) => intervalStats(output, w, [p.rise - w.start, p.next - w.start])
  const before = stats(previous)
  const now = stats(pulse)
  if (!before || !now) return { reason: 'A1 was not recorded throughout both periods.' }
  const drift = Math.max(Math.abs(now.mean - before.mean), Math.abs(now.peakToPeak - before.peakToPeak))
  if (!(drift <= tolerance)) return { reason: 'Mean or ripple still differs by over 2 mV. Run longer.' }
  const { mean, peakToPeak, rms } = now
  // A two-point exponential fit uses actual edge voltages, including the
  // right boundary. Unlike the fit, Vpp and RMS exclude that boundary.
  const { rise, fall, next } = pulse
  const [v0, vh, v1] = [rise, fall, next].map((tick) => readAt(output, w, tick))
  let fit: FilterReading['fit']
  if (
    typeof v0 === 'number' &&
    typeof vh === 'number' &&
    typeof v1 === 'number' &&
    vh < 5 &&
    v1 > 0 &&
    vh - v0 > 1e-6 &&
    vh - v1 > 1e-6
  ) {
    fit = {
      up: (fall - rise) / Math.log((5 - v0) / (5 - vh)),
      down: (next - fall) / Math.log(vh / v1),
    }
  }
  return { reading: { closed, wiper, code: sample.code, pulse, mean, peakToPeak, rms, drift, fit } }
}

// Only the other S1 position can be historical. Always measure the active
// row again, even if the learner flips the switch twice on the same tick.
export function filterExperiment(path: FilterPath, f: Frame, before?: Frame) {
  const setup = filterSetup(path, f)
  const check = filterCheck(setup, f)
  const earlier = before && filterCheck(filterSetup(path, before), before).reading
  const other =
    earlier &&
    earlier.closed !== setup.closed &&
    earlier.wiper === setup.wiper &&
    earlier.code === setup.sample?.code
      ? earlier
      : undefined
  const closed = setup.closed ? check.reading : other
  const open = setup.closed ? other : check.reading
  return { setup, ...check, closed, open }
}
