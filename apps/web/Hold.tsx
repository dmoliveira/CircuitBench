import { useEffect } from 'react'
import { MousePointerClick } from 'lucide-react'
import { buttonLamp } from '../../packages/lessons/button'
import type { Frame } from '../../packages/runtime/frame'
import type { Circuit } from '../../packages/topology'
import { current } from './branches'

export type PressButton = (id: string, on: boolean, source: 'guide' | 'Enter') => void

// The tray and guide are two positions for the same momentary contact. A
// drawer closing (including on rotation) must release only its own presses.
export function Hold({
  id,
  press,
  running,
  f,
  lamp,
}: {
  id: string
  press: PressButton
  running: boolean
  f: Frame
  lamp?: Circuit
}) {
  const release = () => press(id, false, 'guide')
  useEffect(
    () => () => {
      release()
      press(id, false, 'Enter')
    },
    [id],
  )
  const down = !!f.inputs[id]
  const led = lamp && buttonLamp(lamp)
  const reading = !led
    ? 'No LED'
    : f.error
      ? 'Unknown'
      : !f.cycle
        ? 'Power off'
        : current(f.reading.amps[led.id])
  return (
    <button
      className={`hold${down ? ' down' : ''}${lamp ? ' lampHold' : ''}`}
      disabled={!running}
      aria-pressed={down}
      aria-label={lamp ? `Hold ${id}` : undefined}
      aria-description={
        lamp ? `${running ? '' : 'Run first. '}${led?.id ?? 'LED'} · ${reading}` : undefined
      }
      onPointerDown={(e) => {
        if (!e.isPrimary || e.button !== 0) return
        e.currentTarget.setPointerCapture(e.pointerId)
        press(id, true, 'guide')
      }}
      onPointerUp={release}
      onPointerCancel={release}
      onLostPointerCapture={release}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && !e.repeat) press(id, true, 'Enter')
      }}
      onBlur={() => press(id, false, 'Enter')}
    >
      <MousePointerClick />
      {lamp ? (
        <>
          <span>
            {running ? (
              `Hold ${id}`
            ) : (
              <>
                Run<span>, then hold</span>
              </>
            )}
          </span>
          <strong>
            {led && <small>{led.id}</small>}
            {reading}
          </strong>
        </>
      ) : (
        <>
          Hold button<kbd>Space</kbd>
        </>
      )}
    </button>
  )
}
