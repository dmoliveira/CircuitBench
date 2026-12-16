import type { Window } from '../../packages/instruments'
import { holdTimes, type ContactCapture } from '../../packages/instruments/debounce'
import { TraceWave } from './Bus'
import { tones } from './Scope'

export const decision = {
  changed: 'Switch',
  unchanged: 'Already there',
  short: 'Too short',
  waiting: 'Waiting',
  unknown: 'Input gap',
}

export function duration(ticks: number) {
  return ticks < 16000 ? `${ticks / 16} µs` : `${Number((ticks / 16000).toFixed(4))} ms`
}

export function IdealHold({ hold, set }: { hold: number; set: (ms: number) => void }) {
  return (
    <label>
      Ideal hold
      <select aria-label="Ideal hold time" value={hold} onChange={(e) => set(Number(e.target.value))}>
        {holdTimes.map((ms) => (
          <option key={ms} value={ms}>
            {ms} ms
          </option>
        ))}
      </select>
    </label>
  )
}

export function ContactWave({
  capture,
  w,
  index,
  choose,
  label,
}: {
  capture: ContactCapture
  w: Window
  index: number
  choose: (index: number) => void
  label: string
}) {
  const { samples, model, intervals, actual, predicted } = capture
  const counts = [intervals.length, actual, predicted]
  const points = intervals.filter((e) => e.cycle >= w.start && e.cycle <= w.end)
  return (
    <div className="spiCapture">
      <div className="spiWires" aria-label="Change counts">
        {['D2', 'D8', 'Ideal'].map((pin, i) => (
          <span key={pin} style={{ color: tones[i] }}>
            {pin} <b>{counts[i]}</b>
          </span>
        ))}
      </div>
      {intervals.length ? (
        <TraceWave
          f={{ trace: samples }}
          w={w}
          traces={{ ideal: model }}
          pins={['D2', 'D8', 'ideal']}
          points={points}
          description={`${label}. Measured D2: ${intervals.length} changes, measured D8: ${actual}, ideal filter: ${predicted}. Choose a D2 change.`}
          highlight={(e) => (e === intervals[index] ? 'selected' : undefined)}
          pick={(e) => choose(intervals.indexOf(e))}
        />
      ) : (
        <div className="spiEmpty">
          <strong>Can one press become many?</strong>
          <span>Run and hold the button, or compare both sketches on 02 Bounce.</span>
        </div>
      )}
    </div>
  )
}
