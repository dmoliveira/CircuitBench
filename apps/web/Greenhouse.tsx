import { useEffect, useMemo, useRef, useState } from 'react'
import { Activity, BookOpen, ChevronRight, FileDown, Sun, Thermometer, Timer } from 'lucide-react'
import { holdTrace } from '../../packages/instruments/adc'
import {
  greenhouse,
  glyph,
  nominalBin,
  scanCsv,
  scanNote,
  type Scan,
} from '../../packages/instruments/greenhouse'
import type { Frame } from '../../packages/runtime'
import type { Circuit } from '../../packages/topology'
import { isDigit, segments7 } from '../../packages/topology/digit'
import { SegmentLens } from './Display'
import { setting } from './LiveControl'
import { download } from './firmware'
import { tones } from './Scope'
import { contactName, type Contact } from './Switches'

export function useGreenhouse(f: Frame, enabled: boolean, initialScan?: number) {
  const [tick, choose] = useState<number | undefined>(initialScan)
  const result = useMemo(() => (enabled ? greenhouse(f) : undefined), [enabled, f])
  const scans = result?.scans ?? []
  const index = tick == null ? scans.length - 1 : scans.findIndex((s) => s.tick === tick)
  const scan = scans[index]
  return { tick, choose, index, result, scan, note: scan && scanNote(scan) }
}

export type EnvironmentControls = {
  set: (id: string, value: number) => void
  contact: Contact
  timing: () => void
  initialScan?: number
}

type Props = EnvironmentControls & {
  f: Frame
  c: Circuit
  state: ReturnType<typeof useGreenhouse>
  replays: () => void
  select: (id: string) => void
  mark?: () => void
  adc: (index: number) => void
  expanded: boolean
}

const sensors = [
  { id: 'LDR1', kind: 'ldr', name: 'Light', unit: 'lx', choices: [1, 10, 100, 500, 1000], Icon: Sun },
  { id: 'NTC1', kind: 'ntc', name: 'Heat', unit: '°C', choices: [0, 25, 30, 32, 35], Icon: Thermometer },
] as const

function Environment({
  c,
  f,
  set,
  select,
  contact,
}: Pick<Props, 'c' | 'f' | 'set' | 'select' | 'contact'>) {
  const dip = c.parts.find((p) => p.id === 'DS1' && p.kind === 'dip')
  return (
    <div className="climateNow" role="group" aria-label="Environment now">
      {sensors.map(({ id, kind, name, unit, choices, Icon }, i) => {
        const p = c.parts.find((p) => p.id === id && p.kind === kind)
        const value = p && setting(p, f)
        const closed = dip && Boolean(setting(dip, f) & (1 << i))
        const label = dip ? `${contactName(dip, i)} · ${name} return` : 'DS1 missing'
        return (
          <div key={id}>
            <button
              className="climateReturn"
              role="switch"
              aria-label={label}
              title={label}
              aria-checked={!!closed}
              disabled={!dip}
              onClick={() => dip && contact(dip.id, 1 << i)}
            >
              <Icon style={{ color: tones[i] }} />
              <span>{name}</span>
              {i + 1} {dip ? (closed ? 'On' : 'Off') : '—'}
            </button>
            <button
              className="climateSet"
              title={`Inspect ${id}`}
              disabled={!p}
              onClick={() => select(id)}
            >
              <b>{value == null ? 'Missing' : `${value} ${unit}`}</b>
              <ChevronRight />
            </button>
            <div>
              {choices.map((v) => (
                <button
                  key={v}
                  disabled={!p}
                  aria-label={`Set ${id} to ${v} ${unit}`}
                  aria-pressed={value === v}
                  onClick={() => set(id, v)}
                >
                  {v}
                </button>
              ))}
            </div>
          </div>
        )
      })}
    </div>
  )
}

const labels = (mask: number) => segments7.filter((_, i) => mask & (1 << i))
function message(s: Scan) {
  const samples = [s.light, s.heat]
  const floating = samples.filter((v) => v.voltage == null)
  if (floating.length) return `${floating.map((v) => v.pin).join(' + ')} floating · fallback`
  if (s.high == null) return 'Unknown pin level'
  if (s.lit == null) return 'No DIS1 reading'
  if (s.high !== s.lit) return `Check ${labels(s.high ^ s.lit).join(', ')}`
  const rail = samples.filter((v) => v.code < 16 || v.code >= 1008)
  if (rail.length) return `${rail.map((v) => v.pin).join(' + ')} near rail`
  if (glyph(s.high) === 'C') return 'Checking pair'
  return s.high & 128 ? 'Point on · hot' : 'Point off'
}

function Strip({ state }: Pick<Props, 'state'>) {
  const { index, choose, result } = state
  const strip = useRef<HTMLDivElement>(null)
  const scans = result!.scans
  // Limit the number of live DOM elements even after minutes of sampling.
  // The time selector still addresses the entire retained ADC history.
  const start = Math.max(0, Math.min(index - 5, scans.length - 11))
  useEffect(() => {
    const row = strip.current
    const pick = row?.querySelector<HTMLButtonElement>('[aria-pressed=true]')
    if (!row || !pick) return
    const x = pick.offsetLeft
    if (x < row.scrollLeft) row.scrollLeft = x
    if (x + pick.offsetWidth > row.scrollLeft + row.clientWidth)
      row.scrollLeft = x + pick.offsetWidth - row.clientWidth
  }, [index, start])
  return (
    <div
      className="scanStrip"
      ref={strip}
      role="group"
      aria-label="D8 scans · light and heat codes with measured digit"
    >
      {scans.slice(start, start + 11).map((s, i) => {
        const label = glyph(s.lit)
        const detail = `Scan ${start + i + 1} · ${(s.tick / 16000).toFixed(3)} ms · A4 ${s.light.code} · A5 ${s.heat.code} · DIS1 ${label}`
        return (
          <button
            key={s.tick}
            aria-label={detail}
            title={detail}
            aria-pressed={index === start + i}
            className={s.high !== s.lit ? 'mismatch' : ''}
            onClick={() => choose(s.tick)}
          >
            {[s.light, s.heat].map((v, j) => (
              <i
                key={v.pin}
                style={{
                  background: tones[j],
                  height: v.voltage == null ? 0 : `${1 + (v.code * 20) / 1023}px`,
                }}
              />
            ))}
            <b>{label === 'Partial' ? '?' : label === 'Dark' ? '–' : label}</b>
          </button>
        )
      })}
    </div>
  )
}

function Calibration({ scan }: { scan: Scan }) {
  return (
    <div className="climateDetail">
      <strong>What fits each ADC code?</strong>
      {[scan.light, scan.heat].map((s, i) => {
        const bin = nominalBin(s)
        return (
          <span key={s.pin}>
            {s.pin} at tick {s.cycle} ·{' '}
            {bin
              ? `≈ ${bin[0].toFixed(2)} to ${bin[1].toFixed(2)} ${sensors[i].unit}`
              : 'Outside calibration'}
          </span>
        )
      })}
      <p>
        The switches and presets show the environment now. Each bar shows a held code. The digit comes
        from the LED currents at the following D8 edge. Ranges assume the original sensors, 5 V and both
        10 kΩ returns closed.
      </p>
    </div>
  )
}

export function Greenhouse({
  c,
  f,
  set,
  contact,
  select,
  replays,
  timing,
  state,
  mark,
  adc,
  expanded,
}: Props) {
  const { result, scan, tick, choose } = state
  if (!result) return null
  const { scans, clipped, skipped, rewired } = result
  const expired = tick != null && f.cycle >= tick && !scan
  const changed =
    scan && !mark && f.paused && [scan.light, scan.heat].some((s) => holdTrace(f, s) === 'changed')
  const display = c.parts.find((p) => p.id === 'DIS1' && isDigit(p.kind))
  return (
    <div className="climateInstrument">
      <div className="climateHead">
        <button onClick={replays} title="Open greenhouse replays" aria-label="Replays">
          <BookOpen /> <span>Replays</span>
        </button>
        <button onClick={timing} title="Compare sensor timing">
          <Timer /> Timing
        </button>
        <select
          aria-label="Greenhouse scan"
          disabled={!scans.length}
          value={scan?.tick ?? ''}
          onChange={(e) => choose(Number(e.target.value))}
        >
          {!scan && <option value="">{expired ? 'Unavailable' : 'D8 scans'}</option>}
          {scans.map((s, i) => (
            <option key={s.tick} value={s.tick}>
              #{i + 1} · {(s.tick / 16000).toFixed(3)} ms
            </option>
          ))}
        </select>
        <button onClick={() => choose(undefined)} aria-pressed={tick == null}>
          Latest
        </button>
        <button
          title="Export greenhouse CSV"
          disabled={!scans.length}
          onClick={() => download('greenhouse.csv', scanCsv(result), 'text/csv')}
        >
          <FileDown />
          <span>CSV</span>
        </button>
        <small>Amber · A4 light &nbsp; Blue · A5 heat &nbsp; Digit · DIS1</small>
      </div>
      {!!scans.length && <Strip state={state} />}
      {changed && (
        <small className="scanGap">
          Voltage changed on a hold tick. Scope shows the last state. Open A4 or A5 for the held value.
        </small>
      )}
      {!!(clipped || skipped || rewired) && (
        <small className="scanGap">
          {[clipped && 'Clipped', rewired && 'After edit', !!skipped && `${skipped} unpaired D8 edges`]
            .filter(Boolean)
            .join(' · ')}
        </small>
      )}
      <div className="climatePanels">
        <Environment {...{ c, f, set, contact, select }} />
        {scan ? (
          <>
            <div className="climateHolds">
              {[scan.light, scan.heat].map((s, i) => (
                <button
                  key={s.pin}
                  title={`Open ${s.pin} hold in ADC`}
                  onClick={() => adc(scan.event + i)}
                >
                  <b style={{ color: tones[i] }}>{s.pin}</b>
                  <span>{s.voltage == null ? 'Floating' : `${s.voltage.toFixed(3)} V`}</span>
                  <b>{s.code}</b>
                  <ChevronRight />
                </button>
              ))}
              <button
                disabled={!mark}
                onClick={mark}
                title={
                  mark
                    ? 'Mark both ADC holds on the oscilloscope'
                    : f.paused
                      ? 'Scope needs both held voltages in the trace. Open A4 or A5 for the ADC reading.'
                      : 'Pause with both holds in the trace'
                }
              >
                <Activity /> {(scan.heat.cycle - scan.light.cycle) / 16} µs · Scope
              </button>
            </div>
            <div className="climateGlass">
              <button title="Inspect DIS1 now" disabled={!display} onClick={() => select('DIS1')}>
                {scan.lit != null && <SegmentLens active={labels(scan.lit)} />}
                <span>
                  GPIO <b>{glyph(scan.high)}</b>
                  <br />
                  DIS1 <b>{glyph(scan.lit)}</b>
                </span>
              </button>
              <strong className={scan.high !== scan.lit || glyph(scan.high) === 'E' ? 'mismatch' : ''}>
                {message(scan)}
              </strong>
              {scan.amps != null && <small>{(scan.amps * 1000).toFixed(3)} mA</small>}
            </div>
          </>
        ) : (
          <div className="climateIntro">
            <strong>
              {expired
                ? 'Scan unavailable · choose Latest'
                : f.cycle
                  ? 'Waiting for A4, A5 and a D8 edge'
                  : 'Run or choose a replay'}
            </strong>
            <p>
              The digit shows light from 0 to 9. The point warns of heat. Open DS1.1 or DS1.2 to
              interrupt a sensor, then close it. Look for E → C → a number.
            </p>
          </div>
        )}
      </div>
      {expanded && scan && <Calibration scan={scan} />}
    </div>
  )
}
