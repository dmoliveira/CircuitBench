import {
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type Ref,
} from 'react'
import {
  Activity,
  Binary,
  Check,
  Cpu,
  ChevronDown,
  ChevronUp,
  Download,
  Gauge,
  Maximize2,
  Minimize2,
  NotebookPen,
  SquareTerminal,
  Waypoints,
  Cable,
  RotateCw,
  Timer,
  TriangleAlert,
  Clock3,
  Waves,
  Sprout,
} from 'lucide-react'
import { profiles, type Circuit, type Topology } from '../../packages/topology'
import type { Frame, Trigger } from '../../packages/runtime'
import type { Lesson } from '../../packages/lessons'
import type { CheckSummary, LampTrial } from '../../packages/lessons/lamp'
import {
  channels,
  vcd,
  capture,
  windowAt,
  timeDivisions,
  cursorWindow,
  locateEvent,
  type Probe,
  type Window,
} from '../../packages/instruments'
import { lineNote, serialNote } from '../../packages/instruments/serial'
import type { SpiConfig } from '../../packages/instruments/spi'
import { scopePairs, type ScopePairs, type ScopeSetup } from '../../packages/instruments/setup'
import { adcMarker, adcNote, conversion } from '../../packages/instruments/adc'
import { groupFindings, missingAck } from '../../packages/instruments/diagnostics'
import { contactFirmware, download } from './firmware'
import type { SwitchSelection } from './SwitchComparison'
import type { MeterProps } from './Meter'
import { Diagnostics, investigation, type ProbeAction } from './Diagnostics'
import type { Monitor as MonitorState } from './Serial'
import { panel } from './panel'
import { useSpi, useI2c, useQuadrature, useInterrupts, useDebounce, useGreenhouse } from './useDecoders'
import type { EnvironmentControls } from './Greenhouse'
import { markers, type Method } from '../../packages/instruments/interrupts'
import { readMeter } from './multimeter'
import { LiveReadings } from './LiveReadings'
import { Scope, tones, cursorNote } from './Scope'

const tabs = [
  ['Oscilloscope', Activity],
  ['Serial monitor', SquareTerminal],
  ['Logic analyser', Binary],
  ['Multimeter', Gauge],
  ['Diagnostics', TriangleAlert],
  ['ADC samples', Cpu],
  ['SPI decoder', Waypoints],
  ['I²C decoder', Cable],
  ['Encoder decoder', RotateCw],
  ['Interrupts', Timer],
  ['Debounce', Waves],
  ['Greenhouse dashboard', Sprout],
] as const
export const buildTab = tabs.length
const Serial = panel(tabs[1][0], () => import('./Serial'))
const Meter = panel(tabs[3][0], () => import('./Meter'))
const Adc = panel(tabs[5][0], () => import('./Adc'))
const Spi = panel(tabs[6][0], () => import('./Spi'))
const I2c = panel(tabs[7][0], () => import('./I2c'))
const Quadrature = panel(tabs[8][0], () => import('./Quadrature'))
const Interrupts = panel(tabs[9][0], () => import('./Interrupts'))
const Debounce = panel(tabs[10][0], () => import('./Debounce'))
const Greenhouse = panel(tabs[11][0], () => import('./Greenhouse'))

export type ScopeHandle = {
  markVoltage: (pin: string, tick: number) => boolean
  markInterval: (start: number, end: number) => boolean
  inspectByte: (index: number) => void
  inspectSpi: (config?: SpiConfig, start?: number) => void
  serialHex: () => void
}
type Marks = number[] | { cycle: number; changeTick: number; offsets: number[] }
type Props = {
  scopeRef?: Ref<ScopeHandle>
  firstGuide: boolean
  quickHold?: ReactNode
  quickBuild?: ReactNode
  f: Frame
  starting: boolean
  stale: boolean
  c: Circuit
  t: Topology
  tab: number
  show: (i: number) => void
  adcIndex?: number
  openDial?: () => void
  quickGuide?: ReactNode
  chooseAdc: (index?: number) => void
  hash: string
  multimeter: MeterProps
  issue: string
  trial?: LampTrial
  lastCheck?: CheckSummary
  lampLesson: boolean
  checkCircuit?: () => void
  contacts?: (selection: SwitchSelection) => void
  environment?: EnvironmentControls
  setTrial: (trial: LampTrial) => void
  replays: () => void
  chooseIssue: (id: string) => void
  probe: ProbeAction
  logReading: (text: string) => void
  send: (s: string) => void
  trigger: (request?: Trigger) => void
  armed?: Trigger
  advanced: boolean
  big: boolean
  expand: () => void
  preset?: Lesson['scope']
  scope: ScopeSetup
  configure: (change: ScopeSetup) => void
  interruptReplays?: () => void
  select: (p: string) => void
}

export function Instruments({
  scopeRef,
  firstGuide,
  quickHold,
  quickBuild,
  f,
  starting,
  stale,
  c,
  t,
  tab,
  show,
  adcIndex,
  openDial,
  quickGuide,
  chooseAdc,
  hash,
  multimeter,
  issue,
  trial,
  lastCheck,
  lampLesson,
  checkCircuit,
  contacts,
  environment,
  setTrial,
  replays,
  chooseIssue,
  probe,
  logReading,
  send,
  trigger,
  armed,
  advanced,
  big,
  expand,
  preset,
  scope,
  configure,
  interruptReplays,
  select,
}: Props) {
  const idleHint = stale
    ? 'Review code changes first'
    : starting
      ? 'Waiting for the first frame…'
      : f.error
        ? 'Simulation stopped · retry'
        : undefined
  const profile = profiles[c.board]
  const [analogue] = useState(t.used.has(profile.adc.pins[0]) ? profile.adc.pins[0] : undefined)
  const { overrides, scale = preset?.msPerDiv ?? 100 } = scope
  const [defaults] = useState<ScopePairs>(
    () =>
      preset?.probes ?? [
        [analogue ?? (!t.used.size && !lampLesson ? '5V' : profile.input), 'GND'],
        [
          analogue
            ? profile.teaching
              ? '3V3'
              : '5V'
            : !t.used.size && !lampLesson
              ? '3V3'
              : profile.output,
          'GND',
        ],
      ],
  )
  const { pairs, across } = useMemo(
    () => scopePairs(c, t, defaults, preset, overrides),
    [c, t, defaults, preset, overrides],
  )
  const [[a, refA], [b, refB]] = pairs
  const refs = [refA, refB]
  function setProbe(i: number, pin: string, reference: string) {
    const copy = overrides?.slice() ?? []
    copy[i] = [pin, reference]
    configure({ overrides: copy })
  }
  useEffect(() => {
    if (armed && armed.pin !== b) trigger()
  }, [armed, b, trigger])
  const [monitor, Monitor] = useState<MonitorState>({ view: 'Text', line: '', ending: '\n' })
  const [edge, Edge] = useState<Trigger['edge']>('rising')
  const [selection, setMarks] = useState<Marks>([]),
    [detail, setDetail] = useState<{ cycle: number; window: Window }>(),
    [saved, V] = useState<Frame>(),
    [defaultLogic] = useState(
      () =>
        preset?.logic ??
        t.headers
          .map(({ id }) => id)
          .filter((s) => /^(D\d|IO\d)/.test(s) && s !== a && s !== b)
          .sort((x, y) => Number(t.used.has(y)) - Number(t.used.has(x)))
          .slice(0, 6),
    )
  const additional = scope.additional ?? defaultLogic
  const pins = channels(t)
  const digital = tab === 2
  const base = windowAt(f.cycle, scale * 160000, preset?.anchored)
  const zoomed = f.paused && detail?.cycle === f.cycle ? detail.window : undefined
  const window = zoomed ?? base
  const shift = window.start - base.start
  // A guided interval belongs to one paused observation. Scrolling relative
  // offsets into a later run would falsely label a different interval.
  const marks = Array.isArray(selection)
    ? selection
    : selection.cycle === f.cycle && selection.changeTick === f.changeTick
      ? selection.offsets
      : []
  const cursor = marks.map((n) => n - shift)
  const closer =
    f.paused && !zoomed && f.trace.length ? cursorWindow(base, marks, f.trace[0].cycle) : undefined
  const previous = saved && windowAt(saved.cycle, base.span, preset?.anchored)
  const comparison =
    previous && previous.start + shift <= previous.end
      ? {
          start: previous.start + shift,
          span: window.span,
          end: Math.min(previous.end, previous.start + shift + window.span),
        }
      : undefined
  function setCursors(offsets: number[]) {
    setMarks(offsets.map((n) => n + shift))
    if (!offsets.length) setDetail(undefined)
  }
  useImperativeHandle(scopeRef, () => ({
    inspectSpi(config, start) {
      if (config) spi.configure(config)
      spi.choose(start == null ? undefined : { start, byte: 0, bit: 0 })
      show(6)
    },
    serialHex() {
      Monitor((m) => ({ ...m, view: 'Hex', focusByte: false }))
      show(1)
    },
    inspectByte(index) {
      Monitor((m) => ({ ...m, view: 'Timing', selected: f.serialDropped + index, focusByte: true }))
      show(1)
    },
    markInterval(start, end) {
      if (!f.paused || !preset?.probes || !preset.msPerDiv || !f.trace.length) return false
      const fit = locateEvent(
        f.trace,
        f.cycle,
        preset.anchored ? end : start,
        preset.msPerDiv,
        preset.anchored,
      )
      if (!fit) return false
      const view = windowAt(f.cycle, fit.scale * 160000, preset.anchored)
      if (start < Math.max(view.start, f.trace[0].cycle) || end > view.end || start >= end) return false
      configure({ overrides: undefined, scale: fit.scale })
      setDetail(undefined)
      setMarks({
        cycle: f.cycle,
        changeTick: f.changeTick,
        offsets: [start - view.start, end - view.start],
      })
      show(0)
      return true
    },
    markVoltage(pin, tick) {
      const event = f.paused && locateEvent(f.trace, f.cycle, tick, scale, preset?.anchored)
      if (!event) return false
      if (pin !== a || refA !== 'GND') setProbe(0, pin, 'GND')
      if (event.scale !== scale) configure({ scale: event.scale })
      setDetail(undefined)
      setMarks([event.offset])
      show(0)
      return true
    },
  }))
  const traces = [a, b, ...additional]
  const probes: Probe[] = digital
    ? traces.map((pin) => ({ pin }))
    : [a, b].map((pin, i) => ({ pin, reference: refs[i] }))
  const caught = f.triggered?.pin === b && f.triggered.edge === edge
  const withRefs = !digital && (big || refs.some((pin) => pin !== 'GND'))
  const opts = [...new Set([...pins, ...traces, ...refs])].map((k) => <option key={k}>{k}</option>)
  const [logged, setLogged] = useState(0)
  useEffect(() => {
    if (!logged) return
    const id = setTimeout(() => setLogged(0), 1600)
    return () => clearTimeout(id)
  }, [logged])
  const { meter, paths } = multimeter
  const adcTab = tab === 5
  const spiTab = tab === 6
  const i2cTab = tab === 7
  const encoderTab = tab === 8
  const interruptTab = tab === 9
  const contactTab = tab === 10
  const climateTab = tab === 11
  const climate = useGreenhouse(f, climateTab, environment?.initialScan)
  const scan = climate.scan
  const holds = scan && adcMarker(f, scan.light, 0.02)
  const matchingHolds = scan && holds && adcMarker(f, scan.heat, holds.scale)
  function markHolds() {
    if (!holds || !matchingHolds) return
    configure({
      overrides: [
        ['A4', 'GND'],
        ['A5', 'GND'],
      ],
      scale: holds.scale,
    })
    const view = windowAt(f.cycle, holds.scale * 160000)
    const offsets = [holds.hold, matchingHolds.hold]
    const interval = cursorWindow(view, offsets, f.trace[0].cycle)
    setDetail(interval ? { cycle: f.cycle, window: interval } : undefined)
    setMarks(offsets)
    show(0)
  }
  const contact = useDebounce(f, contactTab)
  const event = contact.edge
  const contactCursor =
    contactTab && f.paused && event?.response != null && locateEvent(f.trace, f.cycle, event.cycle, 0.01)
  const irq = useInterrupts(f, interruptTab)
  const inputCursor = f.paused && irq.edge ? locateEvent(f.trace, f.cycle, irq.edge.cycle, 2) : undefined
  const encoder = useQuadrature(f, encoderTab, c.board === 'uno')
  const phaseCursor =
    f.paused && encoder.edge
      ? locateEvent(f.trace, f.cycle, encoder.edge.cycle, encoder.detail ? 0.2 : 2, preset?.anchored)
      : undefined
  const spi = useSpi(f, spiTab, profile.teaching)
  const hasCBT = c.parts.some((p) => p.kind === 'cbt')
  const monitorI2c = profile.i2c && (hasCBT || (t.used.has('SDA') && t.used.has('SCL')))
  const i2c = useI2c(f, i2cTab || monitorI2c, hasCBT)
  const nack = monitorI2c ? missingAck(f.trace, i2c.config, i2c.capture.transfers.at(-1)) : undefined
  const findings = trial && !trial.choice ? [] : f.reading.diagnostics
  const groups = groupFindings(t, nack ? [...findings, nack] : findings)
  const warnings = groups.filter((group) => !group.main.advisory).length
  const diagnosis = tab === 4 ? investigation(c, t, f, groups, issue, trial, lampLesson) : undefined
  const fault = diagnosis?.d
  const held =
    fault?.code === 'ADC_FLOATING'
      ? f.adc.findIndex((s) => s.cycle === fault.sampleTick && s.pin === fault.pins[0])
      : -1
  const pair = diagnosis?.pair
  const pairCursor =
    f.paused &&
    pair &&
    locateEvent(f.trace, f.cycle, pair[preset?.anchored ? 1 : 0], 0.01, preset?.anchored)
  const bus = i2cTab ? i2c : spi
  const samples = bus.word?.samples
  const busCursor =
    f.paused && samples
      ? locateEvent(
          f.trace,
          f.cycle,
          samples[preset?.anchored ? samples.length - 1 : 0].cycle,
          0.05,
          preset?.anchored,
        )
      : undefined
  function connectLogic(required: string[], scale: number) {
    configure({
      overrides: [
        [required[0], 'GND'],
        [required[1], 'GND'],
      ],
      additional: [...new Set([...required, ...additional, a, b, ...pins])].slice(2, 8),
      scale,
    })
  }
  function markEdges(pins: string[], ticks: [number, number], scale: number) {
    connectLogic(pins, scale)
    const view = windowAt(f.cycle, scale * 160000, preset?.anchored)
    const offsets = ticks.map((tick) => tick - view.start)
    const interval = cursorWindow(view, offsets, f.trace[0].cycle)
    setDetail(interval ? { cycle: f.cycle, window: interval } : undefined)
    setMarks(offsets)
    show(2)
  }
  function markInterrupt(m: Method) {
    const e = irq.edge
    const response = e?.[m].tick
    if (!inputCursor || !e || response === undefined) return
    const first = e.before[0] !== e.after[0] ? 'D2' : 'D3'
    markEdges(
      [first, markers[m], 'D2', 'D3', 'D11', 'D10', 'D12', 'D8', 'D9'],
      [e.cycle, response],
      inputCursor.scale,
    )
  }
  function markPhase() {
    if (!phaseCursor || !encoder.edge) return
    connectLogic([encoder.config.a, encoder.config.b], phaseCursor.scale)
    const view = windowAt(f.cycle, phaseCursor.scale * 160000, preset?.anchored)
    const span = (encoder.detail ? 2 : 20) * 16000
    const start = Math.max(view.start, Math.min(view.end - span, encoder.edge.cycle - span / 2))
    setDetail(
      span < view.span
        ? { cycle: f.cycle, window: { start, span, end: Math.min(start + span, view.end) } }
        : undefined,
    )
    setMarks([phaseCursor.offset])
    show(2)
  }
  function markBus() {
    if (!samples || !busCursor) return
    connectLogic(
      i2cTab
        ? [i2c.config.scl, i2c.config.sda]
        : [spi.config.clock, spi.config.select, spi.config.mosi, spi.config.miso],
      busCursor.scale,
    )
    const view = windowAt(f.cycle, busCursor.scale * 160000, preset?.anchored)
    const word = cursorWindow(
      view,
      [samples[0].cycle - view.start, samples[samples.length - 1].cycle - view.start],
      f.trace[0].cycle,
    )
    setDetail(word ? { cycle: f.cycle, window: word } : undefined)
    setMarks([samples[bus.bit].cycle - view.start])
    show(2)
  }
  const sample = adcTab ? conversion(f, adcIndex) : undefined
  const adcCursor = sample && adcMarker(f, sample, scale, preset?.anchored)
  const loggable =
    climateTab ||
    contactTab ||
    interruptTab ||
    adcTab ||
    spiTab ||
    i2cTab ||
    encoderTab ||
    tab === 1 ||
    tab === 3 ||
    !!diagnosis?.note ||
    ((digital || tab === 0) && cursor.length > 0)
  const serialReading =
    tab === 1 ? (monitor.view === 'Text' ? lineNote(f) : serialNote(f, monitor.selected)) : undefined
  const timing = tab === 1 && monitor.view === 'Timing'
  const byteIndex = monitor.selected == null ? f.serial.length - 1 : monitor.selected - f.serialDropped
  const serialDetails =
    timing || (tab === 1 && !c.parts.length)
      ? { index: byteIndex, expand: timing && !big ? expand : undefined }
      : undefined
  const marker =
    timing && f.paused && f.serial[byteIndex]
      ? locateEvent(f.trace, f.cycle, f.serial[byteIndex].cycle, scale, preset?.anchored)
      : undefined
  const unavailable =
    tab === 3 &&
    (meter.current
      ? !f.cycle || !paths.some((p) => p.id === meter.branch)
      : !!meter.follow && !paths.some((p) => p.id === meter.follow))
  function log() {
    if (diagnosis?.note) {
      logReading(diagnosis.note)
    } else if (climateTab) {
      if (!climate.note) return
      logReading(climate.note)
    } else if (contactTab) {
      if (!contact.note) return
      logReading(`D8 · ${contactFirmware(hash)} · SHA-256 ${hash}\n${contact.note}`)
    } else if (interruptTab) {
      if (!irq.note) return
      logReading(irq.note)
    } else if (encoderTab) {
      if (!encoder.note) return
      logReading(encoder.note)
    } else if (spiTab || i2cTab) {
      if (!bus.note) return
      logReading(bus.note)
    } else if (adcTab) {
      if (!sample) return
      logReading(adcNote(sample))
    } else if (tab === 1) {
      if (!serialReading) return
      logReading(serialReading)
    } else if (tab === 3) {
      const { display, detail, branch } = readMeter(c, t, f, meter, paths)
      const source = branch ? `${branch.name} · ${detail}` : detail
      logReading(
        f.cycle
          ? `[${f.cycle / 16000} ms] ${source}: ${display}`
          : `[Power off] ${meter.positive} ↔ ${meter.negative}: ${display} · ${detail}`,
      )
    } else logReading(cursorNote(f, window, probes, cursor))
    setLogged((n) => n + 1)
  }
  const tabStrip = useRef<HTMLDivElement>(null)
  const [allTools, revealAll] = useState(false)
  useEffect(() => {
    // Keep the active instrument visible on narrow touch displays, including
    // when a lesson opens the rightmost tab or a decoder jumps back to Logic.
    const strip = tabStrip.current
    const active = strip?.querySelector<HTMLButtonElement>('.active')
    if (!strip || !active) return
    const reveal = () => {
      const x = active.getBoundingClientRect().left - strip.getBoundingClientRect().left
      if (x < 0) strip.scrollLeft += Math.floor(x)
      else if (x + active.offsetWidth > strip.clientWidth)
        strip.scrollLeft += Math.ceil(x + active.offsetWidth - strip.clientWidth)
    }
    const observer = new ResizeObserver(reveal)
    observer.observe(strip)
    observer.observe(active)
    reveal()
    return () => observer.disconnect()
  }, [tab, loggable, warnings, allTools, firstGuide])
  return (
    <section className="tray">
      <div className="trayNav">
        {quickHold && <div className="lampBar">{quickHold}</div>}
        {quickGuide}
        <div className="trayTabs" ref={tabStrip}>
          {quickBuild && (
            <button
              className={`buildTab${tab === buildTab ? ' active' : ''}`}
              aria-pressed={tab === buildTab}
              onClick={() => show(buildTab)}
            >
              Build
            </button>
          )}
          {tabs.map(([name, Icon], i) =>
            (firstGuide && !allTools && i !== tab && (i === 2 || i >= 5)) ||
            (i === 5 && !profile.adc) ||
            (i === 6 && !profile.spi) ||
            (i === 7 && !profile.i2c) ||
            (i === 9 && !interruptReplays) ||
            (i === 10 && !contacts) ||
            (i === 11 && !environment) ? null : (
              <button
                key={name}
                title={name}
                aria-label={name}
                aria-pressed={tab === i}
                onClick={() => show(i)}
                className={tab === i ? 'active' : ''}
              >
                <Icon />
                <span>{i >= 5 ? name.split(' ')[0] : name}</span>
                {i === 4 && warnings > 0 && <em>{warnings}</em>}
              </button>
            ),
          )}
          {firstGuide && (
            <button
              className="moreTools"
              aria-label={allTools ? 'Show lesson instruments' : 'Show all instruments'}
              aria-expanded={allTools}
              onClick={() => revealAll(!allTools)}
            >
              {allTools ? 'Less' : 'More'}
            </button>
          )}
        </div>
        <div className="trayTools">
          {loggable && (
            <button
              className="logReading"
              aria-label="Log reading"
              title={
                tab === 1
                  ? monitor.view === 'Text'
                    ? 'Log last complete line (ending in LF)'
                    : 'Log the selected transmit byte'
                  : 'Add reading to lab notes'
              }
              onClick={log}
              disabled={
                unavailable ||
                (tab === 1 && !serialReading) ||
                (adcTab && !sample) ||
                (encoderTab && !encoder.note) ||
                (interruptTab && !irq.note) ||
                (contactTab && !contact.note) ||
                (climateTab && !climate.note) ||
                ((spiTab || i2cTab) && !bus.note)
              }
            >
              {logged ? <Check /> : <NotebookPen />}
              <span aria-live="polite">{logged ? 'Logged' : 'Log reading'}</span>
            </button>
          )}
          <button
            title={digital ? 'Export VCD' : 'Export trace JSON'}
            disabled={!f.trace.length || (!digital && hash === '…')}
            onClick={() =>
              digital
                ? download('logic.vcd', vcd(f.trace, [...new Set(traces)], f.cycle))
                : download(
                    'circuitbench.json',
                    capture(f, c.board, hash, { probes, window, cursors: cursor }),
                    'application/json',
                  )
            }
          >
            <Download />
          </button>
          <button title={big ? 'Reduce instruments' : 'Expand instruments'} onClick={expand}>
            {big ? <Minimize2 /> : <Maximize2 />}
          </button>
          <button
            title={tab < 0 ? 'Show instruments' : 'Collapse instruments'}
            onClick={() => show(tab < 0 ? 0 : -1)}
          >
            {tab < 0 ? <ChevronUp /> : <ChevronDown />}
          </button>
        </div>
      </div>
      {tab >= 0 && (
        <div className="trayBody">
          {tab === buildTab && quickBuild}
          {(tab === 0 || digital) && (
            <div className="scope">
              <div
                className={`channelControls${digital && big ? ' eight' : ''}${withRefs ? ' differential' : ''}`}
              >
                {traces.slice(0, digital && big ? 8 : 2).map((pin, i) => (
                  <div className="scopeChannel" key={i} style={{ color: tones[i] }}>
                    <b>CH{i + 1}</b>
                    <select
                      aria-label={`Channel ${i + 1}`}
                      value={pin}
                      onChange={(e) => {
                        const next = e.target.value
                        if (i < 2) setProbe(i, next, refs[i])
                        else {
                          const copy = additional.slice()
                          copy[i - 2] = next
                          configure({ additional: copy })
                        }
                      }}
                    >
                      {opts}
                    </select>
                    {withRefs && (
                      <>
                        <b>−</b>
                        <select
                          aria-label={`Channel ${i + 1} reference`}
                          value={refs[i]}
                          onChange={(e) => setProbe(i, pin, e.target.value)}
                        >
                          {opts}
                        </select>
                      </>
                    )}
                  </div>
                ))}
                <label>
                  <Clock3 />
                  <select
                    aria-label="Time per division"
                    value={window.span / 160000}
                    onChange={(e) => {
                      configure({ scale: +e.target.value })
                      setCursors([])
                    }}
                  >
                    {timeDivisions.map((n) => (
                      <option key={n} value={n}>
                        {n < 1 ? n * 1000 + ' µs' : n + ' ms'}/div
                      </option>
                    ))}
                  </select>
                </label>
                {(advanced || big || armed || caught) && (
                  <div className="trigger">
                    <button
                      title={`Trigger edge: ${edge}. Switch to ${edge === 'rising' ? 'falling' : 'rising'}`}
                      onClick={() => {
                        const next = edge === 'rising' ? 'falling' : 'rising'
                        Edge(next)
                        if (armed) trigger({ pin: b, edge: next })
                      }}
                    >
                      {edge === 'rising' ? '↑' : '↓'}
                    </button>
                    <button
                      className={armed ? 'lit' : caught ? 'caught' : ''}
                      aria-pressed={!!armed}
                      title={armed ? 'Disarm trigger' : `Pause on the next ${edge} logic edge of ${b}`}
                      onClick={() => trigger(armed ? undefined : { pin: b, edge })}
                    >
                      {b} {armed ? 'armed' : caught ? 'caught' : 'trigger'}
                    </button>
                  </div>
                )}
              </div>
              <Scope
                {...{ f, idleHint, probes, window, saved, comparison, setCursors }}
                zoomed={!!zoomed}
                zoom={
                  zoomed
                    ? () => setDetail(undefined)
                    : closer
                      ? () => setDetail({ cycle: f.cycle, window: closer })
                      : undefined
                }
                supply={profile.logic}
                periodPin={preset?.period}
                initialChannel={preset?.channel ?? (analogue ? 0 : 1)}
                cursors={cursor}
              />
            </div>
          )}
          {diagnosis && (
            <Diagnostics
              {...{ c, f, probe }}
              checkCircuit={checkCircuit}
              lastCheck={lastCheck}
              view={diagnosis}
              setTrial={setTrial}
              replays={replays}
              choose={chooseIssue}
              mark={
                pair && pairCursor
                  ? () => markEdges([profile.input, profile.output], pair, pairCursor.scale)
                  : undefined
              }
              clock={
                fault?.code === 'BUS_NO_ACK'
                  ? () => {
                      i2c.choose({ start: fault.start, byte: fault.byte, bit: 8 })
                      show(7)
                    }
                  : undefined
              }
              hold={
                held >= 0
                  ? () => {
                      chooseAdc(f.adcDropped + held + 1)
                      show(5)
                    }
                  : undefined
              }
            />
          )}
          {tab === 1 ? (
            <Serial
              idleHint={idleHint}
              f={f}
              uno={!profile.teaching}
              state={monitor}
              change={Monitor}
              send={send}
              expanded={big}
              details={serialDetails}
              mark={
                marker
                  ? () => {
                      configure({ scale: marker.scale })
                      setDetail(undefined)
                      setMarks([marker.offset])
                      show(0)
                    }
                  : undefined
              }
            />
          ) : tab === 3 ? (
            <Meter {...multimeter} {...{ f, c, t }} />
          ) : climateTab && environment ? (
            <Greenhouse
              {...{ c, f, select, replays }}
              {...environment}
              state={climate}
              expanded={big}
              mark={matchingHolds ? markHolds : undefined}
              adc={(event) => {
                chooseAdc(event)
                show(5)
              }}
            />
          ) : contactTab && contacts ? (
            <Debounce
              {...{ f, hash, stale }}
              compare={contacts}
              state={contact}
              replays={replays}
              check={checkCircuit}
              mark={
                contactCursor
                  ? () => markEdges(['D2', 'D8'], [event.cycle, event.response!], contactCursor.scale)
                  : undefined
              }
            />
          ) : interruptTab && interruptReplays ? (
            <Interrupts
              f={f}
              state={irq}
              replays={interruptReplays}
              mark={inputCursor ? markInterrupt : undefined}
            />
          ) : encoderTab ? (
            <Quadrature f={f} pins={pins} state={encoder} mark={phaseCursor ? markPhase : undefined} />
          ) : i2cTab ? (
            <I2c f={f} pins={pins} state={i2c} mark={busCursor ? markBus : undefined} />
          ) : spiTab ? (
            <Spi f={f} pins={pins} state={spi} mark={busCursor ? markBus : undefined} />
          ) : adcTab ? (
            <Adc
              f={f}
              teaching={profile.teaching}
              openDial={openDial}
              selected={adcIndex}
              choose={chooseAdc}
              expanded={big}
              mark={
                sample && adcCursor
                  ? (interval) => {
                      setProbe(0, sample.pin, 'GND')
                      configure({ scale: adcCursor.scale })
                      setDetail(undefined)
                      setMarks(interval ? [adcCursor.hold, adcCursor.ready] : [adcCursor.hold])
                      show(0)
                    }
                  : undefined
              }
            />
          ) : null}
          {tab < 5 && !serialDetails && (tab !== 3 || c.parts.length > 0) && (
            <LiveReadings
              {...{ c, t, f, starting, probes, window, select, saved }}
              across={!digital ? across : undefined}
              branch={preset?.branch ?? preset?.across?.part}
              period={preset?.period}
              compact={(tab === 0 || tab === 3) && !big}
              compare={advanced || big ? () => V(saved ? undefined : f) : undefined}
            />
          )}
        </div>
      )}
    </section>
  )
}
