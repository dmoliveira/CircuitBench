import { ArrowLeft, BookOpen } from 'lucide-react'
import { teachingExample } from '../../packages/board-c3/examples'
import { ledOhms, outputOhms } from '../../packages/electrical'
import { lampPath, type ButtonSteps, type LampReference } from '../../packages/lessons/button'
import { buttonCircuit, profiles, type Circuit, type Topology } from '../../packages/topology'
import { BenchThumb } from './BenchThumb'
import { current, voltage } from './branches'

export type Comparison = {
  reference?: LampReference
  returnName?: string
  revision: string
  sketch: string
  stale: boolean
  back: () => void
  log: (text: string) => void
}
type Props = Comparison & {
  c: Circuit
  t: Topology
  steps: ButtonSteps
  error: boolean
  edit: (c: Circuit) => void
}

// Predict just the two series loads in this lesson, with the pin driven high.
// A changed program need not drive the pin at all. Only a trace can supply
// the measured column, including when an LED knee is above the supply.
function estimate(supply: number, ohms: number, knee: number) {
  const amps = Math.max(0, supply - knee) / (ohms + outputOhms + ledOhms)
  return { amps, output: supply - outputOhms * amps }
}
const example = {
  circuit: buttonCircuit,
  ohms: buttonCircuit.parts.find((p) => p.kind === 'resistor')!.value,
  knee: buttonCircuit.parts.find((p) => p.kind === 'led')!.value,
}
const exampleReading = estimate(profiles.uno.logic, example.ohms, example.knee)

function difference(delta: number) {
  if (Math.abs(delta) < 0.5e-6) return 'Currents agree within 0.0005 mA.'
  return `C3 drew ${current(Math.abs(delta))} ${delta > 0 ? 'more' : 'less'}.`
}

export default function BoardComparison({
  c,
  t,
  reference,
  returnName,
  back,
  log,
  revision,
  sketch,
  stale,
  steps,
  error,
  edit,
}: Props) {
  const uno = reference ?? example
  const baseline = reference?.light ?? exampleReading
  const path = lampPath(c, t)
  const ohms = path?.resistor.value
  const knee = path?.led.value
  const observed = steps.press?.response ?? steps.light
  const press = !stale && !error && path && observed?.id === path.led.id ? observed : undefined
  const earlier = press && !steps.press?.response
  const exercise = !stale && !error && path && teachingExample(sketch)
  const otherGoal = exercise && !exercise.risesOnPress
  const prediction = path && estimate(profiles.c3.logic, path.resistor.value, path.led.value)
  const changed =
    knee !== uno.knee && ohms !== uno.ohms
      ? 'The resistor and LED knee differ. Match both to isolate the voltage change.'
      : knee !== uno.knee
        ? 'The LED knee also differs. Match the LEDs to isolate the voltage change.'
        : ohms !== uno.ohms
          ? 'The resistor also differs. Match the resistors to isolate the voltage change.'
          : ''
  const delta = press && difference(press.amps - baseline.amps)
  const waiting = stale
    ? 'Review your sketch changes before measuring.'
    : error
      ? 'Simulation stopped. Retry Run before measuring.'
      : !path
        ? 'Wiring changed. Use the two paths above to reconnect the button and lamp, or Undo.'
        : steps.press?.end != null
          ? 'No IO5 low → IO4 high response recorded. Hold longer or check the sketch.'
          : 'Will 3.3 V give more or less current? Run and hold the button, then release.'

  function setLoad(resistance: number, forward: number) {
    if (!path) return
    edit({
      ...c,
      parts: c.parts.map((p) => {
        if (p === path.resistor) return { ...p, value: resistance }
        if (p === path.led) return { ...p, value: forward }
        return p
      }),
    })
  }

  function record() {
    if (!press || !path || !prediction) return
    log(
      [
        'Board comparison · lamp during a press',
        `Uno R3 · 5 V · ${reference ? `Measured${reference.earlier ? ' on an earlier press' : ''} · ${reference.name} · ${reference.firmware} · ${reference.imageHash.slice(0, 12)} · tick ${reference.light.tick} · D2 ${voltage(reference.light.input)}` : 'Example · D2 low'} · D8 ${voltage(baseline.output)} · ${uno.ohms} Ω · ${uno.knee} V LED knee · ${current(baseline.amps)}`,
        `ESP32-C3 · 3.3 V · Measured${earlier ? ' on an earlier press' : ''} · teaching sketch ${revision} · tick ${press.tick} · IO5 ${voltage(press.input)} · IO4 ${voltage(press.output)} · ${path.resistor.id} ${ohms} Ω · ${knee} V LED knee · ${press.id} ${current(press.amps)}`,
        `C3 estimate with IO4 driven high: ${current(prediction.amps)}. ${delta} Difference calculated before rounding. ${changed || 'Same resistor and LED knee.'}`,
      ].join('\n'),
    )
  }

  return (
    <section className="boardComparison" aria-label="Compare boards">
      <div className="pairedLamps">
        <div role="group" aria-label="Uno reference">
          <b>Uno · 5 V</b>
          <BenchThumb preview={uno.circuit} />
          <span>D2 → D8</span>
          <span>
            {uno.ohms} Ω · {uno.knee} V knee
          </span>
          <small>{reference ? (reference.earlier ? 'Measured earlier' : 'Measured') : 'Example'}</small>
          <strong>{current(baseline.amps)}</strong>
          <span>D8 {voltage(baseline.output)}</span>
        </div>
        <div role="group" aria-label="C3 press">
          <b>C3 · 3.3 V</b>
          <BenchThumb preview={c} />
          <span>IO5 → IO4</span>
          <span>{path ? `${ohms} Ω · ${knee} V knee` : 'Check wiring'}</span>
          <small>
            {press
              ? earlier
                ? 'Measured earlier'
                : 'Measured'
              : otherGoal
                ? 'Different task'
                : 'Awaiting press'}
          </small>
          <strong>{current(press?.amps)}</strong>
          <span>IO4 {voltage(press?.output)}</span>
        </div>
      </div>
      <div role="status">
        {press ? (
          <p>
            <b>{delta}</b> IO5 low and IO4 high · tick {press.tick}.
            {earlier && steps.press?.end != null && ' No response recorded on the latest press.'}
          </p>
        ) : exercise ? (
          <p>
            <b>{exercise.name}.</b> {exercise.response}{' '}
            {otherGoal && 'Use Code → Restore example for the press comparison.'}
          </p>
        ) : (
          <p>{waiting}</p>
        )}
        {path && changed && <p className="changedLoad">{changed}</p>}
      </div>
      {path && prediction && (
        <>
          <details>
            <summary>Estimate the C3 current</summary>
            <p>
              Assume IO4 drives high. Subtract the LED knee from 3.3 V. Include the {outputOhms} Ω output
              and {ledOhms} Ω LED slope.
            </p>
            <code>
              {path.led.value >= profiles.c3.logic
                ? 'Below or at the knee: no forward current.'
                : `(3.3 − ${knee}) / (${ohms} + ${outputOhms} + ${ledOhms}) A`}
            </code>
            <p>
              Estimate: {current(prediction.amps)} · IO4 {voltage(prediction.output)}
            </p>
            <p>The comparison uses unrounded currents.</p>
          </details>
          <div className="compareActions">
            <button className="action" onClick={record} disabled={!press || revision === '…'}>
              <BookOpen /> Log comparison
            </button>
            <p>Try a different {path.resistor.id}. Changes pause the run. Measure again.</p>
            <div>
              {[1000, 470].map((value) => (
                <button
                  key={value}
                  aria-label={`Set ${path.resistor.id} to ${value} Ω`}
                  aria-pressed={ohms === value}
                  disabled={ohms === value}
                  onClick={() => setLoad(value, path.led.value)}
                >
                  {value === 1000 ? '1 kΩ' : '470 Ω'}
                </button>
              ))}
              {changed && (knee !== uno.knee || ![1000, 470].includes(uno.ohms)) && (
                <button onClick={() => setLoad(uno.ohms, uno.knee)}>Match Uno load</button>
              )}
            </div>
          </div>
        </>
      )}
      <button className="action returnBoard" onClick={back}>
        <ArrowLeft /> {returnName ? `Return to Uno · ${returnName}` : 'Open Uno example'}
      </button>
    </section>
  )
}
