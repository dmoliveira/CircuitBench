import { useRef, useState } from 'react'
import {
  ArrowLeftRight,
  BookOpen,
  Check,
  ChevronRight,
  FlaskConical,
  Lightbulb,
  ListChecks,
  PanelRightClose,
  RotateCw,
  SlidersHorizontal,
  Trash2,
  Unplug,
} from 'lucide-react'
import { catalogue, profiles, type Circuit, type Part, type Topology } from '../../packages/topology'
import { leadNames } from '../../packages/topology/placement'
import type { Timeline } from '../../packages/topology/history'
import { potential } from '../../packages/electrical'
import type { Frame } from '../../packages/runtime'
import type { Lesson } from '../../packages/lessons'
import { checkStatus, type CheckSummary, type LampTrial } from '../../packages/lessons/lamp'
import type { ButtonSteps } from '../../packages/lessons/button'
import PartArt from './PartArt'
import { PartValue } from './PartValue'
import { ClipDiagram, Continuity, type ContinuityTools } from './Continuity'
import { Hold, type PressButton } from './Hold'
import { LampPath } from './LampPath'
import { panel } from './panel'
import type { Comparison } from './BoardComparison'
import { BuildInstruction, BuildLink } from './FirstBuild'
import type { BuildPlan, BuildStep } from '../../packages/lessons/firstBuild'
import { ranges, setting } from './LiveControl'
import { Presets } from './Presets'
import type { SampleTools } from './SampleGuide'
import type { MixTools } from './MixGuide'
import type { DividerTools } from './DividerGuide'
import type { ChargeTools } from './ChargeGuide'
import type { DriverTools } from './DriverGuide'
import type { BridgeTools } from './BridgeGuide'
import type { FilterTools } from './FilterGuide'
import type { LedcTools } from './LedcGuide'
import type { PrintTools } from './PrintGuide'
import type { SpiTools } from './SpiGuide'
import type { LatencyTools } from './LatencyGuide'
import { SwitchPad, latched, type Contact } from './Switches'
import { branches, current, driverLabel, levelLabel, mix, voltage } from './branches'
import { Palette } from './Palette'
import { isDigit } from '../../packages/topology/digit'
import { displayReading } from '../../packages/electrical/display'
import { DisplayFace, DisplayGuide, SegmentMap, segmentRoute, commonMove } from './Display'
import { EncoderPad, swapPhases, type EncoderControls } from './Encoder'
import { workMs, workSetting } from '../../packages/instruments/interrupts'
import { findingKey, groupFindings, type Finding } from '../../packages/instruments/diagnostics'

const BoardComparison = panel('board comparison', () => import('./BoardComparison'))
const SampleGuide = panel('A0 controls', () => import('./SampleGuide'))
const MixGuide = panel('RGB currents', () => import('./MixGuide'))
const DividerGuide = panel('divider comparison', () => import('./DividerGuide'))
const ChargeGuide = panel('charging experiment', () => import('./ChargeGuide'))
const DriverGuide = panel('GPIO voltage drops', () => import('./DriverGuide'))
const BridgeGuide = panel('bridge balance', () => import('./BridgeGuide'))
const FilterGuide = panel('PWM filter', () => import('./FilterGuide'))
const LedcGuide = panel('IO4 PWM', () => import('./LedcGuide'))
const PrintGuide = panel('serial bytes', () => import('./PrintGuide'))
const SpiGuide = panel('SPI bit order', () => import('./SpiGuide'))
const LatencyGuide = panel('serial delay', () => import('./LatencyGuide'))
export type Sweep = { initial: number; before?: Timeline }
type Props = {
  c: Circuit
  t: Topology
  f: Frame
  selected: string
  select: (s: string) => void
  edit: (c: Circuit) => void
  lesson: Lesson
  num: number
  inspect: boolean
  tab: (v: boolean) => void
  open: () => void
  close: () => void
  press: PressButton
  firstGuide: boolean
  plan?: BuildPlan
  powered: boolean
  powerOff: () => void
  build: (step: BuildStep) => void
  steps: ButtonSteps
  lastCheck?: CheckSummary
  running: boolean
  set: (id: string, v: number, sweep?: Sweep) => void
  contact: Contact
  encoder: EncoderControls
  advanced: boolean
  remove: () => void
  step: (id: string) => void
  rotate: (p: Part) => void
  changeLab: () => void
  trial?: LampTrial
  checkCircuit?: () => void
  compare?: () => void
  comparison?: Comparison
  sampling?: SampleTools
  mixer?: MixTools
  divider?: DividerTools
  charging?: ChargeTools
  driver?: DriverTools
  bridge?: BridgeTools
  filter?: FilterTools
  ledc?: LedcTools
  printing?: PrintTools
  shifting?: SpiTools
  latency?: LatencyTools
  continuity?: ContinuityTools
  investigate: (key: string) => void
}
function Warning({ item, open }: { item: Finding; open: Props['investigate'] }) {
  return (
    <button className={item.advisory ? 'analogueInfo' : 'fault'} onClick={() => open(findingKey(item))}>
      {item.message}
      <span>
        {item.advisory ? 'Why is the digital bit unknown?' : 'See evidence'} <ChevronRight />
      </span>
    </button>
  )
}
export default function Guide(props: Props) {
  const { lesson: l, num, inspect, tab, open, close, press, f, running, c, advanced, lastCheck } = props
  const [hint, H] = useState(false)
  const button = c.parts.find((p) => p.kind === 'button')
  const profile = profiles[c.board]
  const lamp = c.parts.find((p) => p.kind === 'led' || p.kind === 'rgb')
  const sensor = c.parts.find((p) => p.kind === 'cbt')
  const { sweep } = l
  const control = sweep && c.parts.find((p) => p.id === sweep.id && p.kind === sweep.kind)
  const encoder = c.parts.find((p) => p.kind === 'encoder')
  const display = c.parts.find((p) => isDigit(p.kind))
  const dialLab = l.key === 'hexDial' && display?.id === 'DIS1'
  const dip = l.interrupts && c.parts.find((p) => p.id === 'DS1' && p.kind === 'dip')
  const delay = f.cycle ? workSetting(f.reading.logic) : dip ? workMs[dip.setting ?? 0] : undefined
  const first = num === 0 && l.key === 'button'
  const { earlier, light, press: attempt } = props.steps
  const response = attempt?.response
  const progress = light ? 3 : attempt ? 2 : f.cycle ? 1 : 0
  const trial = props.trial
  const mystery = trial && !trial.choice
  const steps = trial
    ? [
        ['Compare', 'D8 goes high in all four cases. Which readings tell them apart?'],
        [
          'Measure',
          'Leave the replay paused. Probe anode minus cathode. Compare the LED and R1 currents.',
        ],
        ['Diagnose', 'Return to Diagnostics to choose a path. Log your result before making a repair.'],
      ]
    : first
      ? [
          ['Run the simulation', 'Choose Run above the board.'],
          [
            'Press the button',
            button
              ? `Hold ${button.id} or press Space. Watch ${profile.input}.`
              : 'Fit a pushbutton to continue.',
          ],
          ['Watch the LED', `Does current flow when ${profile.output} goes high?`],
        ]
      : [
          ['Predict', l.predict ?? 'What will the instrument show?'],
          ['Measure', l.test],
          ['Modify', l.change],
        ]
  const fault = !mystery && f.reading.diagnostics[0]
  const building = !!props.plan?.next
  const check = props.checkCircuit && (
    <>
      <button className="action checkCircuit" onClick={props.checkCircuit}>
        <FlaskConical /> Check my circuit
        <ChevronRight />
      </button>
      <p className="versionCheck" role="status">
        This version · {lastCheck ? checkStatus(lastCheck) : 'Not checked'}
      </p>
    </>
  )
  return (
    <aside className="guide pane">
      <div className="panelTabs">
        <button className={!inspect ? 'active' : ''} onClick={() => tab(false)}>
          <ListChecks />
          Lab guide
        </button>
        <button className={inspect ? 'active' : ''} onClick={() => tab(true)}>
          <SlidersHorizontal />
          Inspector
        </button>
        <button className="collapse" title="Hide inspector" onClick={close}>
          <PanelRightClose />
        </button>
      </div>
      {inspect ? (
        <Inspector {...props} />
      ) : (
        <div className={'guideBody' + (props.firstGuide || props.comparison ? ' lampIntro' : '')}>
          <button className="paper" onClick={open} title="Open lesson in notebook">
            <div className="paperMeta">
              LAB {String(num + 1).padStart(2, '0')} <i /> {l.level}
            </div>
            <h2>{l.question}</h2>
            {props.continuity ? (
              <ClipDiagram active={props.continuity.active} />
            ) : props.firstGuide || props.comparison ? (
              <LampPath c={c} t={props.t} f={f} />
            ) : props.divider ||
              props.charging ||
              props.driver ||
              props.bridge ||
              props.latency ||
              props.ledc ||
              props.printing ||
              props.shifting ||
              props.filter ? null : (
              <div className="doodle">
                <PartArt
                  kind={
                    l.key === 'serial'
                      ? 'terminal'
                      : button
                        ? 'button'
                        : l.key === 'thermometer'
                          ? 'dip'
                          : l.key === 'rc' || l.key === 'sample'
                            ? 'capacitor'
                            : (encoder?.kind ??
                              c.parts.find((p) => ranges[p.kind] || latched(p))?.kind ??
                              'resistor')
                  }
                />
                <svg viewBox="0 0 88 30">
                  <path
                    d="M4 20Q28 3 54 13Q65 18 57 21C44 24 47 3 78 13M72 6l8 7-10 3"
                    stroke="#56574b"
                    strokeWidth="1.9"
                    fill="none"
                    strokeLinecap="round"
                  />
                </svg>
                <PartArt
                  kind={
                    l.key === 'filter'
                      ? 'capacitor'
                      : l.key === 'shift'
                        ? 'cb8'
                        : l.key === 'thermometer'
                          ? 'cbt'
                          : (display?.kind ?? lamp?.kind ?? c.board)
                  }
                />
              </div>
            )}
          </button>
          {props.continuity && <Continuity t={props.t} tools={props.continuity} />}
          {props.divider && (
            <DividerGuide {...props.divider} c={c} t={props.t} f={f} edit={props.edit} />
          )}
          {props.charging && (
            <ChargeGuide {...props.charging} c={c} t={props.t} f={f} edit={props.edit} />
          )}
          {props.plan && (
            <BuildInstruction
              plan={props.plan}
              powered={props.powered}
              powerOff={props.powerOff}
              place={props.build}
              select={props.select}
            />
          )}
          <SwitchPad parts={c.parts} frame={f} contact={props.contact} />
          {props.driver && <DriverGuide {...props.driver} c={c} t={props.t} f={f} edit={props.edit} />}
          {props.bridge && <BridgeGuide {...props.bridge} c={c} t={props.t} f={f} edit={props.edit} />}
          {props.filter && <FilterGuide {...props.filter} c={c} t={props.t} f={f} set={props.set} />}
          {props.ledc && <LedcGuide {...props.ledc} c={c} f={f} />}
          {props.printing && <PrintGuide {...props.printing} f={f} />}
          {props.shifting && <SpiGuide {...props.shifting} c={c} t={props.t} f={f} />}
          {props.latency && <LatencyGuide {...props.latency} c={c} t={props.t} f={f} />}
          {control && props.sampling && (
            <SampleGuide
              {...props.sampling}
              board={c.board}
              part={control}
              f={f}
              set={props.set}
              select={props.select}
            />
          )}
          {l.key === 'greenhouse' && (
            <button className="kv" onClick={open} title="Open greenhouse replay challenge">
              DS1 · Light / heat
              <strong>
                Try 7 replays <ChevronRight />
              </strong>
            </button>
          )}
          {l.key === 'open' && c.board === 'uno' && (
            <button className="kv" onClick={open} title="Open fault replay challenge">
              {trial?.name ?? 'LED mysteries'}
              <strong>
                Try 4 replays <ChevronRight />
              </strong>
            </button>
          )}
          {l.contacts && (
            <button className="kv" onClick={open} title="Open contact replay challenge">
              D2 → D8
              <strong>
                Try 5 replays <ChevronRight />
              </strong>
            </button>
          )}
          {l.interrupts && (
            <button className="kv" onClick={open} title="Open interrupt replay challenge">
              {f.cycle ? 'D4/D5' : 'DS1 preset'} · {delay === undefined ? '—' : `${delay} ms`}
              <strong>
                Try 6 replays <ChevronRight />
              </strong>
            </button>
          )}
          {encoder && (
            <>
              <EncoderPad part={encoder} frame={f} {...props.encoder} />
              {l.interrupts && (
                <div className="irqLamps">
                  {['LED1', 'LED2'].map((id, i) => (
                    <button
                      key={id}
                      disabled={!c.parts.some((p) => p.id === id)}
                      onClick={() => props.select(id)}
                    >
                      {i ? 'ISR · D9' : 'Poll · D8'}
                      <strong>{f.cycle ? current(f.reading.amps[id]) : id}</strong>
                    </button>
                  ))}
                </div>
              )}
              <button className="kv" onClick={() => props.select(encoder.id)}>
                Inspect {encoder.id}
                <strong>
                  Contacts <ChevronRight />
                </strong>
              </button>
            </>
          )}
          {display && (
            <DisplayGuide
              part={display}
              frame={f}
              set={props.set}
              select={props.select}
              dial={dialLab ? c.parts.find((p) => p.kind === 'pot' && p.id === 'RV1') : undefined}
              wire={dialLab ? segmentRoute(c, props.t, display, 6).jumper?.id : undefined}
            />
          )}
          {sensor && (
            <button className="kv" onClick={() => props.select(sensor.id)}>
              {sensor.id} · Set ambient{' '}
              <strong>
                {setting(sensor, f)} °C <ChevronRight />
              </strong>
            </button>
          )}
          {lamp?.kind === 'rgb' &&
            (props.mixer ? (
              <MixGuide {...props.mixer} part={lamp} parts={c.parts} f={f} select={props.select} />
            ) : (
              <button className="kv" onClick={() => props.select(lamp.id)}>
                {lamp.id}
                <strong>{mix(lamp, f.reading).name}</strong>
              </button>
            ))}
          {(first || props.comparison) && button && !trial && (!building || props.powered) && (
            <Hold
              id={button.id}
              press={press}
              running={running}
              f={f}
              lamp={props.firstGuide || props.comparison ? c : undefined}
            />
          )}
          {first && (attempt || (earlier && !light)) && (
            <div className="pressEvidence" role="status">
              {earlier && !light && <b>Completed earlier · previous run</b>}
              {attempt && (
                <span>
                  {button?.id}{' '}
                  {attempt.end == null
                    ? 'held'
                    : `released · ${((attempt.end - attempt.start) / 16000).toFixed(3)} ms press`}
                </span>
              )}
              {response ? (
                <>
                  <strong className={response === light ? '' : 'dark'}>
                    {response === light ? 'Last light' : 'No light'} · {response.id}{' '}
                    {current(response.amps)}
                  </strong>
                  <span>
                    {profile.input} low · {voltage(response.input)} → {profile.output} high ·{' '}
                    {voltage(response.output)}
                  </span>
                  <span>
                    Tick {response.tick} ·{' '}
                    {response === light ? 'The press pulls the input to ground.' : 'Check the LED path.'}
                  </span>
                </>
              ) : attempt?.end != null ? (
                <span>No response recorded. Hold longer or check this version.</span>
              ) : null}
              {light && !response && (
                <span>
                  Previous light · {light.id} {current(light.amps)} at tick {light.tick}
                </span>
              )}
            </div>
          )}
          {props.compare && !building && (
            <button
              className="compareBoards"
              aria-label="Compare boards"
              aria-description="Uno 5 V to ESP32-C3 3.3 V"
              onClick={props.compare}
            >
              <ArrowLeftRight /> Compare boards <span>5 → 3.3 V</span>
            </button>
          )}
          {props.comparison && (
            <BoardComparison
              {...props.comparison}
              c={c}
              t={props.t}
              steps={props.steps}
              error={!!f.error}
              edit={props.edit}
            />
          )}
          {!props.firstGuide && check}
          {!props.comparison && !props.continuity && (!building || props.powered) && (
            <div className="stepsLabel">
              {first ? 'Steps observed' : 'Lab steps'} {first && <span>{progress} / 3</span>}
            </div>
          )}
          {!props.comparison &&
            !props.continuity &&
            !building &&
            steps.map(([title, sub], i) => (
              <div
                key={title}
                className={`step ${first && i < progress ? 'done' : i === (first ? progress : 1) ? 'next' : ''}`}
              >
                <span>{first && i < progress ? <Check /> : i + 1}</span>
                <div>
                  <b>{title}</b>
                  {(!props.firstGuide || i === progress) && <p>{sub}</p>}
                </div>
              </div>
            ))}
          {!first && !props.comparison && button && !trial && (
            <Hold id={button.id} press={press} running={running} f={f} />
          )}
          {fault && <Warning item={fault} open={props.investigate} />}
          {props.firstGuide && (!building || (button && lamp)) && check}
          {props.firstGuide && !props.plan && <BuildLink />}
          {mystery && (
            <button className="action" onClick={() => props.investigate('')}>
              <Lightbulb /> Diagnose LED1
            </button>
          )}
          {((first && progress > 1) || (advanced && !mystery) || (!first && hint)) && (
            <p className="why">{l.why}</p>
          )}
          {first && hint && <p className="why">{l.change}</p>}
          {!building && (
            <div className="hintLinks">
              {(first || !advanced || mystery) && (
                <button onClick={() => H(!hint)} aria-expanded={hint}>
                  <Lightbulb />
                  {first
                    ? hint
                      ? 'Hide challenge'
                      : 'Try a challenge'
                    : hint
                      ? 'Hide explanation'
                      : 'Explain the result'}
                </button>
              )}
              <button title="Next lesson" onClick={props.changeLab}>
                Next
                <ChevronRight />
              </button>
            </div>
          )}
        </div>
      )}
    </aside>
  )
}
function Inspector({
  c,
  t,
  f,
  selected: id,
  select,
  edit,
  remove,
  set,
  contact,
  encoder,
  advanced,
  step,
  rotate,
  lesson,
  trial,
  investigate,
}: Props) {
  const p = c.parts.find((p) => p.id === id),
    wire = c.wires.find((w) => w.id === id)
  const socket = t.holes[id]
  const r = f.reading
  const pin = socket ? id : (p ?? wire)?.pins[0]
  const u = (name: string) => potential(r, t, name)
  const update = (changes: Partial<Part>) =>
    edit({ ...c, parts: c.parts.map((x) => (x.id === id ? { ...x, ...changes } : x)) })
  const range = p && ranges[p.kind]
  const display = p && isDigit(p.kind)
  const reroute = display && lesson.key === 'hexDial' && commonMove(c, t, p)
  const swapped = p?.kind === 'encoder' && (lesson.quadrature || lesson.interrupts) && swapPhases(c, p)
  const group = p?.kind === 'rgb' ? mix(p, r) : display ? displayReading(p, r) : undefined
  const chip = p?.kind === 'cb8'
  const thermometer = p?.kind === 'cbt'
  const ic = chip || thermometer
  const sensor = f.thermometers?.[id]
  const register = f.registers?.[id]
  const value = p ? setting(p, f) : 0
  const sweep = useRef<Sweep | undefined>(undefined)
  const release = () => {
    sweep.current = undefined
  }
  return (
    <div className="guideBody inspector">
      <div className="eyebrow">
        {p ? 'Component' : wire ? 'Jumper' : socket ? 'Terminal' : 'Board profile'}
      </div>
      <h2>
        {p
          ? `${id} · ${catalogue[p.kind][0]}`
          : wire
            ? `${id} · Jumper wire`
            : socket
              ? id
              : profiles[c.board].name}
      </h2>
      {!pin && (
        <>
          <p>Choose a component, wire or socket on the bench. Select a terminal below to see its net.</p>
          <div className="tagList">
            {t.headers.map((s) => (
              <button key={s.id} onClick={() => select(s.id)}>
                {s.id}
              </button>
            ))}
          </div>
        </>
      )}
      {p?.kind === 'encoder' ? (
        <>
          <EncoderPad part={p} frame={f} {...encoder} />
          {swapped && (
            <button className="action" onClick={() => edit(swapped)}>
              Swap D2 and D3
            </button>
          )}
          <p>
            CB-Q24 · 24 clicks per turn. The gold dot marks A. Connect COM to ground and use a pull-up on
            each signal.
          </p>
        </>
      ) : display ? (
        <>
          <DisplayFace part={p} frame={f} />
          <SegmentMap key={id} part={p} frame={f} c={c} t={t} select={select} />
          <label>
            Common terminal
            <select
              value={p.kind}
              onChange={(e) => update({ kind: e.target.value === 'digitCA' ? 'digitCA' : 'digit' })}
            >
              <option value="digit">Cathode (−)</option>
              <option value="digitCA">Anode (+)</option>
            </select>
          </label>
          {reroute && (
            <button className="action" onClick={() => edit(reroute.circuit)}>
              {reroute.label}
            </button>
          )}
          <p>
            Pins 3 and 8 are joined. Connect one to{' '}
            {p.kind === 'digitCA'
              ? 'the positive rail and drive segments low'
              : 'ground and drive segments high'}
            . Use a resistor for each segment, including the point.
          </p>
        </>
      ) : (
        p && (
          <div className="insArt">
            <PartArt kind={p.kind} value={p.value} />
          </div>
        )
      )}
      {range && p && (
        <div className="inputRange">
          <label>
            {range.name} · {value} {range.unit}
            <input
              aria-label={range.name}
              type="range"
              min={range.min}
              max={range.max}
              value={value}
              aria-valuetext={`${value} ${range.unit}`}
              onPointerDown={() => {
                sweep.current = { initial: value }
              }}
              onPointerUp={release}
              onLostPointerCapture={release}
              onPointerCancel={release}
              onKeyDown={release}
              onBlur={release}
              onChange={(e) => set(id, +e.target.value, sweep.current)}
            />
          </label>
          <Presets part={p} value={value} set={set} />
        </div>
      )}
      {p && latched(p) && <SwitchPad parts={[p]} frame={f} contact={contact} />}
      {p?.kind === 'button' && (
        <button className="action" onClick={() => set(id, value ? 0 : 1)}>
          {value ? 'Open contact' : 'Close contact'}
        </button>
      )}
      {p && <PartValue key={id} part={p} apply={(value) => update({ value })} />}
      {thermometer && (
        <>
          <p>
            CB-T · Ground /ADD for the next address. Both SDA and SCL need pull-ups. Read register 00 for
            signed °C or 01 for the chip ID.
          </p>
          <div className="kv">
            Address
            <strong>
              {sensor?.address == null ? '—' : '0x' + sensor.address.toString(16).toUpperCase()}
            </strong>
          </div>
          <div className="kv">
            Register 00<strong>{sensor?.temperature == null ? '—' : `${sensor.temperature} °C`}</strong>
          </div>
          <div className="kv">
            Sampled at
            <strong>{sensor?.sampleTick == null ? '—' : `${sensor.sampleTick / 16000} ms`}</strong>
          </div>
          <div className="kv">
            Register pointer<strong>{sensor ? `0${sensor.pointer}` : '—'}</strong>
          </div>
          <div className="kv">
            SDA driver<strong>{sensor?.output ?? 'Off'}</strong>
          </div>
        </>
      )}
      {chip && (
        <>
          <p>
            CB8 · Pin 1 has a gold dot. Pull /CS low to load the byte, then clock MOSI in and MISO out.
            Ground /PHA for trailing-edge sampling or /POL for idle high.
          </p>
          <div className="kv">
            MISO driver<strong>{register?.output ?? 'Off'}</strong>
          </div>
          {register && (
            <>
              <div className="kv">
                {register.selected ? 'Selected' : 'Released'}
                <strong>
                  {register.mode == null ? '—' : `Mode ${register.mode} · ${register.bits} bits`}
                </strong>
              </div>
              <div className="kv">
                Shift register<strong>{register.register.toString(2).padStart(8, '0')}</strong>
              </div>
            </>
          )}
        </>
      )}
      {wire && (
        <Palette
          value={wire.colour}
          pick={(colour) =>
            edit({ ...c, wires: c.wires.map((w) => (w.id === id ? { ...w, colour } : w)) })
          }
        />
      )}
      {p?.kind === 'led' && (
        <Palette value={p.colour ?? '#ff2419'} pick={(colour) => update({ colour })} />
      )}
      {p && (group || p.kind === 'dip' || p.kind === 'pot' || p.kind === 'encoder') && (
        <div className="branchList">
          {branches(p, value).map((ch) => (
            <div className="kv" key={ch.id}>
              {ch.label} ·{' '}
              {display || p.kind === 'encoder'
                ? `${ch.from} → ${ch.to}`
                : p.kind === 'dip'
                  ? `${ch.from} ↔ ${ch.to}`
                  : `${Number(ch.value.toPrecision(6))} ${catalogue[p.kind][3]}`}
              <strong>{current(r.amps[ch.id])}</strong>
            </div>
          ))}
          {group && (
            <div className="kv">
              Total · {f.cycle ? group.name : 'Off'}
              <strong>{f.cycle ? current(group.sum) : '—'}</strong>
            </div>
          )}
        </div>
      )}
      {(p ?? wire)?.pins.map((k, i) => (
        <button className="kv" key={k} onClick={() => select(k)}>
          <span>
            {p ? leadNames(p.kind)[i] : i + 1} · {k}
          </span>
          <strong>{f.cycle ? (u(k) == null ? 'Floating' : voltage(u(k))) : 'Off'}</strong>
        </button>
      ))}
      {p && !group && !['dip', 'pot', 'encoder'].includes(p.kind) && (
        <div className="kv">
          {chip ? 'Into MISO' : thermometer ? 'Into SDA' : 'Branch current'}
          <strong>{current(r.amps[id])}</strong>
        </div>
      )}
      {p && (
        <button className="action" onClick={() => rotate(p)}>
          <RotateCw />
          Rotate {ic || display ? 180 : 90}° <kbd>R</kbd>
        </button>
      )}
      {p && p.pins.length === 2 && (
        <button className="action" onClick={() => update({ pins: [...p.pins].reverse() })}>
          <RotateCw />
          Reverse leads
        </button>
      )}
      {socket && (
        <>
          <div className="kv">
            Voltage<strong>{!f.cycle ? 'Off' : u(id) == null ? 'Floating' : voltage(u(id))}</strong>
          </div>
          <div className="kv">
            Logic
            <strong>
              {!f.cycle ? 'Power off' : r.logic[id] == null ? '—' : levelLabel(r.logic[id])}
            </strong>
          </div>
          {f.drive[id] != null && (
            <>
              <div className="kv">
                Driver<strong>{driverLabel(f.drive[id])}</strong>
              </div>
              {f.drive[id] === 'Z' && (
                <p>
                  The pin listens without driving the wire.{' '}
                  {u(id) == null
                    ? 'Nothing sets a voltage here, so it floats.'
                    : 'The connected circuit sets the voltage.'}
                </p>
              )}
              {r.logic[id] === 'X' && (
                <p>
                  The voltage does not give a reliable digital 0 or 1. The simulator keeps the last known
                  bit, initially 0.
                </p>
              )}
              <div className="kv">
                Sample policy bit<strong>{f.samples[id] ?? 0}</strong>
              </div>
            </>
          )}
          <p>Connected sockets</p>
          <div className="tagList">
            {t.groups[t.net(id)].map((k) => (
              <button key={k} onClick={() => select(k)}>
                {k}
              </button>
            ))}
          </div>
          {t.used.has(id) && (
            <button className="action" onClick={() => select(t.used.get(id)!)}>
              Inspect {t.used.get(id)}
            </button>
          )}
        </>
      )}
      {p && (
        <>
          <p>
            {p.kind === 'encoder'
              ? 'With power on, drag the cap or focus it and use the arrow keys. Shift + arrows steps one phase. Drag the case to move the part.'
              : latched(p)
                ? 'Tap a switch or slide towards ON (I) to close. Drag the rim to move the part.'
                : range
                  ? 'While running, drag the centre up or right to adjust. Drag the rim to move, or pause to lift from anywhere.'
                  : 'Drag on the bench or use the arrow keys to nudge.'}
          </p>
          <button className="action" onClick={() => step(id)}>
            Move to another strip
          </button>
        </>
      )}
      {wire && <p>Drag either plug to reconnect this wire.</p>}
      {(wire || p) && (
        <button className="action danger" onClick={remove}>
          {wire ? <Unplug /> : <Trash2 />}
          {wire ? 'Disconnect wire' : 'Remove part'}
        </button>
      )}
      {(!trial || trial.choice) &&
        groupFindings(t, r.diagnostics).map(({ main }) => (
          <Warning key={findingKey(main)} item={main} open={investigate} />
        ))}
      {advanced && (
        <div className="data">
          <p>
            Cycles · {f.cycle}
            <br />
            Program counter · {f.pc}
            <br />
            KCL residual · {r.residual.toExponential(2)} A<br />
            {f.trace.length} observations
          </p>
          25 Ω drive · 30 kΩ pull-up · 10 Ω LED slope. Nominal model.
        </div>
      )}
    </div>
  )
}
