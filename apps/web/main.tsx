import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import {
  ArrowLeftRight,
  BookOpen,
  Box,
  Cable,
  Check,
  CircleAlert,
  Save,
  ChevronDown,
  CodeXml,
  Cpu,
  FileCode2,
  FlaskConical,
  FolderOpen,
  Hand,
  Layers3,
  Minus,
  MousePointer2,
  Network,
  PanelLeftOpen,
  PanelRightOpen,
  Pause,
  Pipette,
  Play,
  Plus,
  Redo2,
  Rotate3D,
  RotateCcw,
  Scan,
  Settings2,
  StepForward,
  Undo2,
  X,
  Zap,
} from 'lucide-react'
import {
  compile,
  catalogue,
  component,
  profiles,
  pitch,
  switchSetting,
  type Circuit,
  type Kind,
  type Part,
} from '../../packages/topology'
import { footprint, followPlugs } from '../../packages/topology/placement'
import { brush } from '../../packages/topology/encoder'
import {
  begin,
  commit,
  replayStart,
  travel,
  withSettings,
  type Timeline,
} from '../../packages/topology/history'
import { centre } from '../../packages/scene/geometry'
import { project } from '../../packages/scene/view'
import { example, examples, type Example } from '../../packages/topology/examples'
import { labNumber, lessons, type Lesson } from '../../packages/lessons'
import { contactClass, type Experiment } from '../../packages/lessons/classroom'
import type { CheckSummary, LampTrial } from '../../packages/lessons/lamp'
import {
  observeButton,
  restartSteps,
  unoReference,
  type ButtonSteps,
  type LampReference,
} from '../../packages/lessons/button'
import { firstBuild, type BuildStep } from '../../packages/lessons/firstBuild'
import type { DividerState } from '../../packages/lessons/divider'
import type { LatencyHistory } from '../../packages/lessons/latency'
import { emptyFrame, type Frame, type Trigger } from '../../packages/runtime/frame'
import { parseHex } from '../../packages/board-uno/hex'
import { scopePairs, type ScopeSetup } from '../../packages/instruments/setup'
import Bench, { home, type Tool, type BenchHandle } from './Bench'
import type { Choice } from './Parts'
import type { Sweep } from './Guide'
import type { SwitchStudy } from './SwitchComparison'
import type { ContinuityTools } from './Continuity'
import { Palette } from './Palette'
import { setting } from './LiveControl'
import { Instruments, buildTab, type ScopeHandle } from './Instruments'
import { BuildInstruction } from './FirstBuild'
import type { ProbeAction } from './Diagnostics'
import { followPart, initialMeter, meterPaths, meterTerminals, type Tip } from './multimeter'
import { appendReading } from './notes'
import {
  buttonLampHash,
  codeMode,
  dialHash,
  download,
  executable,
  firmware,
  importedSource,
  readA0Hash,
  sha,
  teachingProgram,
  type Program as Sketch,
} from './firmware'
import { archiveLimit, unpack, validateProject } from '../../packages/schema/project'
import { library, openWork, writer, type Entry, type Work } from '../../packages/schema/library'
import { inventory } from './inventory'
import {
  downloadProject,
  prepare,
  recoveryFailed,
  restore,
  session,
  useRecovery,
  type Opened,
  type Recording,
} from './workspace'
import { request } from './companionApi'
import { enableOffline, local } from './offline'
import { OfflineFiles } from './OfflineFiles'
import { useGraphics } from './useRenderer'
import { useMomentary } from './useMomentary'
import { Hold } from './Hold'
import { useSimulation } from './useSimulation'
import { useDigest } from './useRevision'
import {
  ProjectLibrary,
  ReplayControl,
  ReplayUnavailable,
  SaveGuide,
  UnsavedWork,
  type Leaving,
} from './ProjectLibrary'
import { drawer, panel } from './panel'
import '@fontsource-variable/inter'
import '@fontsource/ibm-plex-mono/latin-500.css'
import './style.css'

const Parts = drawer('parts', 'components', () => import('./Parts'))
const Guide = drawer('guide', 'lab guide', () => import('./Guide'))
const SocketPicker = panel('socket picker', () => import('./SocketPicker'))
const Code = panel('editor', () => import('./Code'))
const TeachingExamples = panel('C3 examples', () => import('./TeachingExamples'))
const Schematic = panel('schematic', () => import('./Schematic'))
const Notebook = panel('lab notebook', () => import('./Notebook'))
const ResultSheet = panel('one-page result', () => import('./ResultSheet'))
const LocalBenches = panel('saved benches', () => import('./LocalBenches'))
const LampCheck = panel('circuit check', () => import('./LampCheck'))
const Sampling = panel('sensor timing', () => import('./Sampling'))
const SwitchComparison = panel('sketch comparison', () => import('./SwitchComparison'))
const NativePads = panel('native C3 pad test', () => import('./Companion'))
const tools = [
  ['select', 'Select', MousePointer2],
  ['pan', 'Pan', Hand],
  ['wire', 'Wire', Cable],
  ['probe', 'Probe', Pipette],
  ['orbit', 'Orbit', Rotate3D],
] as const
const cameras = {
  'Top view': home,
  Precision: { ...home, tilt: 0 },
  'Low angle': { ...home, tilt: 52, turn: -14, zoom: 0.87 },
  Oblique: { ...home, tilt: 34, turn: 17, zoom: 0.93 },
  'Board macro': { ...home, tilt: 24, zoom: 1.73, dx: 250 },
  Breadboard: { ...home, zoom: 1.68, dx: -266 },
}
function frameView(c: Circuit, name = 'Top view') {
  const viewport = document.querySelector('.workspace')!
  const w = viewport.clientWidth,
    h = viewport.clientHeight
  const v = cameras[name as keyof typeof cameras]
  if (!c.layout) return { ...v, dx: (v.dx * w) / 850 }
  const [tx, ty] = c.layout.controller ?? [0, 0]
  const [bx, by] = c.layout.breadboard ?? [0, 0]
  const controller = name === 'Board macro',
    bread = name === 'Breadboard'
  const left = Math.min(tx - (c.board === 'uno' ? 86 : 59), bx + 3)
  const right = Math.max(tx - (c.board === 'uno' ? 11 : 30), bx + 89)
  const focusX = controller ? tx - 46 : bread ? bx + 46 : (left + right) / 2
  const focusY = controller ? ty : bread ? by : (ty + by) / 2
  // Home should recover a saved layout even if the boards were rearranged
  // while zoomed out. Macro presets track their respective boards.
  const scale = project(w, h, home).scale
  const zoom =
    controller || bread
      ? v.zoom
      : Math.min(v.zoom, w / (scale * (right - left + 18)), h / (scale * (Math.abs(ty - by) + 104)))
  const next = { ...v, zoom, dx: 0, dy: 0 }
  const pixel = project(w, h, next).xy([focusX, focusY, 5])
  return { ...next, dx: w / 2 - pixel.x, dy: h / 2 - pixel.y }
}
const narrow = () => innerWidth < 1000
const levels = ['Guided', 'Explore', 'Advanced']
function savedLevel() {
  try {
    const value = localStorage.getItem('cb-level-1')
    if (value && levels.includes(value)) return value
  } catch {
    // All three modes also work without persistent storage.
  }
  return 'Guided'
}
function matchesLesson(l: Lesson, key: Example, board: Circuit['board']) {
  return (l.board ?? 'uno') === board && (l.key === key || l.alternatives?.includes(key))
}
function lessonTab(num: number, key: Example, board: Circuit['board']) {
  const lesson = matchesLesson(lessons[num], key, board) ? lessons[num] : undefined
  const profile = profiles[board]
  if (key === 'greenhouse' && board === 'uno') return 11
  if (lesson?.contacts && board === 'uno') return 10
  if (lesson?.interrupts && board === 'uno') return 9
  if (lesson?.quadrature) return 8
  if (lesson?.i2c && profile.i2c) return 7
  if (lesson?.spi && profile.spi) return 6
  if (lesson?.adc && profile.adc) return 5
  return lesson?.serial ? 1 : lesson?.meter ? 3 : 0
}
const initialUrl = new URL(location.href)
const firstLab = Math.max(
  0,
  Math.min(lessons.length - 1, Math.floor(Number(initialUrl.searchParams.get('lab'))) - 1 || 0),
)
const manual = firstLab === 0 && initialUrl.searchParams.get('build') === '1'
type Popup =
  | 'notebook'
  | 'result'
  | 'check'
  | 'timing'
  | 'switches'
  | 'opening'
  | 'replaceSource'
  | 'sketches'
  | 'leaveDraft'
  | 'project'
  | 'settings'
  | 'migration'
  | 'connect'
  | 'board'
  | 'view'
  | 'level'
  | 'native'
  | null
const repo = 'https://github.com/dmoliveira/CircuitBench'
const version = `v${import.meta.env.CB_VERSION}`
const revision: string = import.meta.env.CB_REVISION
const buildTag = revision.slice(0, 7)
type BoardSlot = Opened & { unsaved?: Leaving['kind']; reference?: LampReference }

function recording(f: Frame, initial?: Circuit): Recording | undefined {
  if (initial && f.cycle && f.replayable) return { end: f.cycle, events: f.log, initial }
}

function Modal({
  close,
  title,
  children,
  wide,
}: {
  close: () => void
  title: string
  children: ReactNode
  wide?: boolean
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const element = dialog.current!
    element.showModal()
    // Closing before React detaches the dialog lets the browser return
    // keyboard focus to the opener, including between successive dialogs.
    return () => element.close()
  }, [])
  return (
    <dialog
      ref={dialog}
      aria-label={title}
      className={wide ? 'wide' : ''}
      onCancel={close}
      onClick={(e) => {
        if (e.target === dialog.current) close()
      }}
    >
      <div>
        <div className="dialogTitle">
          <h2>{title}</h2>
          <button onClick={close} title="Close">
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}
function App({ initial, first, notice }: { initial?: Opened; first: Sketch; notice?: string }) {
  const [num, number] = useState(initial?.project.lesson ?? firstLab),
    [key, setKey] = useState<Example>(initial?.project.key ?? lessons[firstLab].key)
  const [walkthrough, setWalkthrough] = useState(initial?.walkthrough ?? manual)
  const [timeline, SetTimeline] = useState(
    () => initial?.timeline ?? begin(example(manual ? 'empty' : key, lessons[firstLab].board)),
  )
  const [name, Name] = useState(initial?.project.name ?? (manual ? 'My button & LED' : examples[key]))
  const [slot, Slot] = useState(() => session(initial))
  const { current: c, undo, redo } = timeline
  const t = useMemo(() => compile(c), [c])
  const lesson = lessons[num]
  const onLesson = matchesLesson(lesson, key, c.board)
  const [timingStarter, setTimingStarter] = useState<Sketch>()
  const [switchStudy, setSwitchStudy] = useState<SwitchStudy>()
  const [program, Program] = useState(first),
    [draft, Draft] = useState(initial?.project.source ?? program.source)
  const [help, showHelp] = useState(false)
  const [previousDraft, keepDraft] = useState<string>()
  const [replacement, propose] = useState<{ program: Sketch; keepReplay: boolean; label?: string }>()
  const [previousBoard, rememberBoard] = useState<BoardSlot>()
  const [reference, setReference] = useState<LampReference>()
  const [carry, setCarry] = useState(true)
  const [leaving, setLeaving] = useState<Leaving>()
  const [f, F] = useState(emptyFrame),
    [running, Run] = useState(false),
    [armed, Arm] = useState<Trigger>(),
    [speed, Speed] = useState(1)
  const [camera, setCamera] = useState(home),
    [focusTarget, focusProbes] = useState<string[] | 0 | 1>(),
    [view, View] = useState('Bench'),
    [tool, Tool] = useState<Tool>('select')
  const [level, Level] = useState(() => (manual && !initial ? 'Guided' : savedLevel()))
  const hiddenMetal = level === 'Guided' && key === 'empty' && lessons[num].key === 'empty'
  const firstGuide = level === 'Guided' && key === 'button' && num === 0 && c.board === 'uno'
  const plan = useMemo(
    () => (firstGuide && walkthrough ? firstBuild(c, t) : undefined),
    [c, t, firstGuide, walkthrough],
  )
  const [side, Side] = useState(!narrow()),
    [right, Right] = useState(!narrow() && level !== 'Explore'),
    [inspect, Inspect] = useState(level !== 'Guided')
  function chooseLevel(next: string) {
    Level(next)
    Inspect(next !== 'Guided')
    Right(!narrow() && next !== 'Explore')
    Side(!narrow())
    try {
      localStorage.setItem('cb-level-1', next)
    } catch {
      // Keep the choice in this tab.
    }
  }
  const [popup, P] = useState<Popup>(initialUrl.hash === '#notebook' ? 'notebook' : null)
  const opening = useRef(0)
  const [high, High] = useState(false),
    [nets, Nets] = useState(true)
  const [flat, graphics] = useGraphics()
  const [selected, Select] = useState(''),
    [pending, Pending] = useState(''),
    [kind, Kind] = useState<Kind>()
  const [angle, Angle] = useState(0),
    [colour, Colour] = useState('#ffac24'),
    [bends, Bends] = useState<number[][]>([])
  const [hover, Hover] = useState(''),
    [chosenTab, Tab] = useState(walkthrough ? buildTab : lessonTab(num, key, c.board)),
    [issue, chooseIssue] = useState(''),
    [big, Big] = useState(false),
    [scope, setScope] = useState<ScopeSetup>(initial?.scope ?? {}),
    [meter, setMeter] = useState(
      () =>
        initial?.meter ??
        initialMeter(c, matchesLesson(lessons[num], key, c.board) ? lessons[num].meter : undefined),
    ),
    [tip, setTip] = useState<Tip>('positive')
  // When the guide would cover the bench, keep the next wiring step below it.
  // Completing the layout restores the scope with its original channel choices.
  const compactPlan = !right && view === 'Bench' && (plan?.next || plan?.conflict) ? plan : undefined
  const tab = chosenTab === buildTab && !compactPlan ? 0 : chosenTab
  const paths = useMemo(() => meterPaths(c, t), [c, t])
  const driver = useMemo(
    () =>
      onLesson && lesson.key === 'driver' && lesson.scope?.probes
        ? scopePairs(c, t, lesson.scope.probes, lesson.scope, scope.overrides).pairs
        : undefined,
    [onLesson, lesson, c, t, scope.overrides],
  )
  const marked =
    tab === 0 && tool === 'select' && !kind && typeof focusTarget === 'number' ? focusTarget : undefined
  const leads = marked != null ? driver?.[marked] : undefined
  const focus = Array.isArray(focusTarget) ? focusTarget : leads
  function move(next: typeof home) {
    focusProbes(undefined)
    setCamera(next)
  }
  // Keep a diagnostic close-up centred when the phone rotates or the
  // instrument tray changes height. A manual camera move takes over.
  useLayoutEffect(() => {
    if (!focus) return
    const sockets = focus.map((id) => t.holes[id]).filter(Boolean)
    if (!sockets.length) return
    const workspace = document.querySelector('.workspace')!
    // In the continuity lesson frame the entire physical clips, not just
    // the two tips (and not the whole circuit after a jumper is fitted).
    const points = hiddenMetal
      ? Object.values(t.holes).filter((s) => sockets.some((pin) => pin.strip === s.strip))
      : sockets
    const xs = points.map((s) => s.x)
    const ys = points.map((s) => s.y)
    const left = Math.min(...xs),
      right = Math.max(...xs)
    const top = Math.min(...ys),
      bottom = Math.max(...ys)
    const resize = new ResizeObserver(() => {
      const { clientWidth: w, clientHeight: h } = workspace
      if (!w || !h) return
      const scale = project(w, h, home).scale
      const flatTips = h < 290 || (w <= 560 && h < 370)
      let paddingY = hiddenMetal ? (w <= 560 ? 166 : h < 230 ? 94 : 144) + (flatTips ? 32 : 100) : 230
      let centreY = h / 2 - (w <= 560 && h > 230 ? 20 : 0)
      // Meter and scope tips can span both Uno headers. Keep their labels
      // between the switch pad and toolbars as the instrument tray resizes.
      if (!hiddenMetal) {
        const bounds = (name: string) => workspace.querySelector(name)?.getBoundingClientRect()
        const controls = bounds('.benchInputs')
        const upper = Math.max(bounds('.viewRow')?.bottom ?? 0, controls?.height ? controls.bottom : 0)
        const lower = bounds('.viewportBase')?.top
        if (lower && lower > upper) {
          paddingY = h - (lower - upper) + (flatTips ? 12 : 112)
          centreY = (upper + lower) / 2 - workspace.getBoundingClientRect().top
        }
      }
      const paddingX = hiddenMetal ? 44 : flatTips ? 176 : 136
      const zoom = Math.max(
        0.25,
        Math.min(
          2.65,
          (w - paddingX) / ((right - left + 1) * scale),
          Math.max(25, h - paddingY) / ((bottom - top + 1) * scale),
        ),
      )
      const next = { ...cameras.Precision, zoom }
      const centre = project(w, h, next).xy([(left + right) / 2, (top + bottom) / 2, 0])
      setCamera({ ...next, dx: w / 2 - centre.x, dy: centreY - centre.y })
    })
    resize.observe(workspace)
    return () => resize.disconnect()
  }, [focus, t, hiddenMetal])
  const [steps, updateSteps] = useState<ButtonSteps>({ events: 0 })
  const [divider, setDivider] = useState<DividerState>()
  const [filterBefore, setFilterBefore] = useState<Frame>()
  const [latencyBefore, setLatencyBefore] = useState<LatencyHistory>()
  const [lastCheck, checked] = useState<CheckSummary>()
  const [message, Message] = useState(notice ?? (initial ? 'Resumed local work' : '')),
    [moving, Moving] = useState('')
  const [names, prefill] = useState<[string, string]>(['', ''])
  const [lit, highlight] = useState('')
  const bench = useRef<BenchHandle>(null)
  const scopeRef = useRef<ScopeHandle>(null)
  const [bounce, Bounce] = useState(key === 'bounce' || key === 'debounce')
  const [chatter, changeChatter] = useState(false)
  const [follow, Follow] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const profile = profiles[c.board],
    advanced = level === 'Advanced',
    stale = draft !== program.source
  const [epoch, Epoch] = useState(0)
  const [printedLine, choosePrintedLine] = useState<number>()
  const [services, Services] = useState({ uno: false, c3: false })
  const modeLabel = codeMode(c.board, services.uno)
  const teachingHash = useDigest(profile.teaching ? program.image : undefined)
  const imageHash = profile.teaching ? teachingHash : program.hash
  useEffect(() => {
    if (local)
      request<typeof services>('capabilities')
        .then(Services)
        .catch((e) => Message(String(e)))
  }, [])
  const projectFile = useRef<HTMLInputElement>(null)
  const [record, Record] = useState<Recording | undefined>(initial?.recording)
  const [trial, setTrial] = useState<LampTrial>()
  const [initialScan, focusScan] = useState<number>()
  const [adcIndex, chooseAdc] = useState<number>()
  // On short screens the tray initially leaves room for the bench and Code.
  // Reveal the lesson's output when a short-screen run starts, including replay.
  const outputLesson =
    onLesson &&
    f.cycle > 0 &&
    ((tab === 1 && !!lesson.serial && !c.parts.length) || (tab === 6 && !!lesson.spi))
  useEffect(() => {
    const tutorial = tab === 10 || tab === 11 || outputLesson
    if (!trial && !focus && !tutorial && !hiddenMetal) return
    const short = matchMedia('(max-height:600px)')
    const rotate = () => {
      if (short.matches && (tab === 3 || tab === 4 || tutorial)) Big(true)
    }
    if (tutorial || hiddenMetal) rotate()
    short.addEventListener('change', rotate)
    return () => short.removeEventListener('change', rotate)
  }, [trial, focus, tab, hiddenMetal, outputLesson])
  const origin = useRef<Circuit | undefined>(undefined)
  const { press, clear: clearHolds } = useMomentary(set)
  useLayoutEffect(() => {
    checked(undefined)
  }, [slot, c.parts, c.wires, program, stale])
  useLayoutEffect(() => {
    if (initial?.timeline.current.layout) move(frameView(initial.timeline.current))
  }, [])
  const { started, starting, updating, boot, rewire, post, stop } = useSimulation(
    (frame) => {
      if (frame.poweredOff) {
        // Final contact positions belong to this run, including any changes
        // still queued in the worker when the reset button was pressed.
        Record(recording(frame, origin.current))
        SetTimeline((state) => withSettings(state, frame.inputs))
        reset()
        return
      }
      F(frame)
      Run(!frame.paused)
      if (frame.notice) Message(frame.notice)
      if (frame.triggered || frame.error) Arm(undefined)
      if (frame.error) {
        updateSteps((previous) => restartSteps(previous))
        return Message(frame.error)
      }
      if (lampLesson)
        updateSteps((previous) =>
          frame.edited ? restartSteps(previous, frame.log.length) : observeButton(previous, c, frame),
        )
    },
    () => {
      if (f.cycle) {
        Record(capture)
        SetTimeline((state) => withSettings(state, f.inputs))
      }
      reset()
      Message('')
      F({
        ...emptyFrame,
        error:
          'Simulation unavailable. Check the connection or restore files in Lab settings, then retry Run or Step.',
      })
    },
  )
  useEffect(() => {
    if (message) {
      const h = setTimeout(() => Message(''), 4500)
      return () => clearTimeout(h)
    }
  }, [message])
  useEffect(() => {
    const mq = matchMedia('(max-width:999px)')
    const resize = () => {
      Side(!mq.matches)
      Right(!mq.matches && level !== 'Explore')
    }
    mq.addEventListener('change', resize)
    return () => mq.removeEventListener('change', resize)
  }, [level])
  function powerOff() {
    if (started.current && !starting) post({ type: 'powerOff' })
    else reset()
  }
  function reset() {
    stop()
    Arm(undefined)
    clearHolds()
    origin.current = undefined
    Run(false)
    F(emptyFrame)
    chooseIssue('')
    setTrial(undefined)
    focusScan(undefined)
    chooseAdc(undefined)
    choosePrintedLine(undefined)
    setDivider(undefined)
    setFilterBefore(undefined)
    setLatencyBefore(undefined)
    updateSteps((previous) => restartSteps(previous))
    Epoch((x) => x + 1)
  }
  function openCode(review = false) {
    P(null)
    Message('')
    View('Code')
    showHelp(review)
    if (narrow()) {
      Side(false)
      Right(false)
    }
    if (innerHeight <= 600) {
      Big(false)
      Tab(-1)
    }
  }
  function run(step?: 'step' | { until: number }) {
    if (stale) return openCode(true)
    if (starting) return
    if (running && !step) {
      // Only the worker knows the final cycle and serial bytes. Let its
      // acknowledgement drive both "Paused" and the last recovery write.
      post({ type: 'pause' })
      return
    }
    if (trial && (step || f.cycle >= trial.end)) setTrial(undefined)
    if (!started.current) {
      if (f.error) {
        Message('')
        F(emptyFrame)
      }
      if (!boot(c, program.image, speed, armed)) return
      origin.current = c
    }
    if (step === 'step') post({ type: 'step', cycles: advanced ? 1 : 16000 })
    else if (step) post({ type: 'stepTo', until: step.until })
    else post({ type: 'play' })
  }
  function set(id: string, value: number, sweep?: Sweep) {
    if (!started.current) {
      const p = c.parts.find((p) => p.id === id)
      if (p && p.kind !== 'button') {
        if (setting(p, emptyFrame) === value) return
        const next = { ...c, parts: c.parts.map((x) => (x.id === id ? { ...x, setting: value } : x)) }
        // Render every detent, but start each preview from the same undo
        // boundary. Returning to the initial value also restores any redo branch.
        if (sweep) {
          const before = (sweep.before ??= timeline)
          applyTimeline(value === sweep.initial ? before : commit(before, next))
        } else edit(next)
      } else if (value) Message('Press Run to power the board first.')
      return
    }
    if (trial) setTrial(undefined)
    if (filtering && id === 'RV1') setFilterBefore(undefined)
    post({
      type: 'set',
      id,
      value,
      bounce: bounce && c.parts.some((p) => p.id === id && p.kind === 'button'),
    })
  }
  function turn(id: string, quarters: number) {
    if (started.current) post({ type: 'turn', id, quarters, bounce: chatter })
    else {
      const part = c.parts.find((p) => p.id === id && p.kind === 'encoder')
      if (part) set(id, brush((part.setting ?? 0) + quarters))
    }
  }
  function contact(id: string, bit: number, closed?: boolean) {
    if (started.current) {
      if (filtering && id === 'S1')
        setFilterBefore(f.paused && !starting && !updating && !stale && !f.error ? f : undefined)
      post({ type: 'contact', id, bit, closed })
    } else {
      const value = c.parts.find((p) => p.id === id)?.setting ?? 0
      set(id, switchSetting(value, bit, closed))
    }
  }
  function select(s: string) {
    Select(s)
    if (s) {
      Inspect(true)
      Right(true)
      if (narrow()) Side(false)
    } else Inspect(false)
  }
  function mode(v: Tool) {
    Tool(v)
    Pending('')
    Kind(undefined)
    Angle(0)
    Moving('')
    Bends([])
    if (v === 'probe') {
      focusProbes(undefined)
      Tab(3)
      setMeter({ ...meter, current: false })
      setTip('positive')
    }
  }
  function edit(next: Circuit) {
    if (next === c || JSON.stringify(next) === JSON.stringify(c)) return true
    return applyTimeline(commit(timeline, next))
  }
  function applyTimeline(state: Timeline) {
    const next = state.current
    try {
      compile(next)
    } catch (e) {
      Message(String(e))
      return false
    }
    // A board translation is purely mechanical. Do not reset a running
    // experiment, discharge its capacitors or invalidate replay.
    if (next.parts !== c.parts || next.wires !== c.wires) {
      setFilterBefore(undefined)
      setLatencyBefore(undefined)
      if (dividing) {
        // Snapshot the last acknowledged DC state before fitting or lifting
        // the load. Keep an unloaded reference while varying R3 alone.
        const before =
          c.parts.length !== next.parts.length
            ? { c, t, f: { cycle: f.cycle, reading: f.reading, drive: f.drive } }
            : divider?.before
        setDivider(!f.cycle || f.error || starting || updating || stale ? undefined : { before })
      }
      setTrial(undefined)
      setMeter((m) => followPart(next, m))
      clearHolds()
      updateSteps((previous) => restartSteps(previous))
      origin.current = undefined
      if (started.current) {
        rewire(next)
        Run(false)
      }
      Record(undefined)
    }
    SetTimeline(state)
    mode('select')
    return true
  }
  function history(back: boolean) {
    const next = travel(timeline, back)
    if (next !== timeline && applyTimeline(next)) select('')
  }
  function remove() {
    if (!c.parts.some((p) => p.id === selected) && !c.wires.some((w) => w.id === selected)) return
    edit({
      ...c,
      parts: c.parts.filter((p) => p.id !== selected),
      wires: c.wires.filter((w) => w.id !== selected),
    })
    select('')
  }
  function place(id: Choice) {
    View('Bench')
    mode(id === 'wire' ? 'wire' : 'select')
    select('')
    if (id !== 'wire') Kind(id)
    if (narrow()) {
      Side(false)
      Right(false)
    }
  }
  function connect(a: string, b: string) {
    let n = 1
    while ([...c.wires, ...c.parts].some((w) => w.id === 'W' + n)) n++
    return edit({ ...c, wires: [...c.wires, { id: 'W' + n, pins: [a, b], colour, bends }] })
  }
  function mark(id: string) {
    Select(id)
    Inspect(true)
  }
  function seat(part: Part, pins: string[], replug?: Map<string, string>) {
    const existing = c.parts.find((x) => x.id === part.id)
    if (existing && existing.pins.every((pin, i) => pin === pins[i])) {
      mode('select')
      mark(part.id)
      return true
    }
    const next = { ...part, pins }
    const parts = existing ? c.parts.map((x) => (x.id === part.id ? next : x)) : [...c.parts, next]
    if (follow && existing && !replug) {
      const plan = followPlugs(t, c.wires, existing, pins)
      if (plan.error) {
        Message(plan.error)
        return false
      }
      replug = plan.next
    }
    const wires = replug
      ? c.wires.map((w) => ({ ...w, pins: w.pins.map((id) => replug!.get(id) ?? id) }))
      : c.wires
    if (!edit({ ...c, parts, wires })) return false
    mark(part.id)
    return true
  }
  function adjust(p: Part, dx: number, dy: number, turns = 0) {
    const [x, y] = centre(p, t.holes)
    // A two-row display or IC needs a half turn to fit back over the trench.
    if (p.pins.length >= 8 && turns === 1) turns = 2
    const target = footprint(t, p, turns).nearest(x + dx * pitch, y + dy * pitch)
    if (!target || (!turns && Math.hypot(target.x - x - dx * pitch, target.y - y - dy * pitch) > 0.1)) {
      Message('No holes at that position. Drag to another strip.')
      return
    }
    seat(p, target.pins)
  }
  function socket(s: string, choice = kind) {
    if (!t.holes[s]) {
      Message('Select a valid socket name.')
      return false
    }
    if (choice) {
      const p = c.parts.find((p) => p.id === moving) ?? component(c, choice)
      const target = footprint(t, p, angle).at(t.holes[s])
      if (!target) {
        Message('Choose a breadboard socket where all leads fit.')
        return false
      }
      return seat(p, target.pins)
    }
    if (tool === 'probe') {
      setMeter({ ...meter, follow: undefined, current: false, [tip]: s })
      setTip(tip === 'positive' ? 'negative' : 'positive')
      Tab(3)
      return true
    }
    if (t.used.has(s)) {
      if (tool === 'wire')
        Message(`${s} is occupied by ${t.used.get(s)}. Choose a free socket on its strip.`)
      else select(t.used.get(s)!)
      return false
    }
    if (pending) return connect(pending, s)
    if (tool === 'select') select(s)
    Tool('wire')
    Pending(s)
    return true
  }
  // The board switcher keeps one return slot. Offer the exact experiment
  // that would be lost, including when it's on the other board.
  function beforeOpening(next: Circuit, proceed: () => void, opened?: Opened) {
    if (next.board === c.board && unsaved) {
      setLeaving({ project: snapshot().project, kind: unsaved, proceed })
    } else if (next.board !== c.board && previousBoard?.unsaved && previousBoard !== opened) {
      setLeaving({ project: previousBoard.project, kind: previousBoard.unsaved, proceed })
    } else return proceed()
    P('leaveDraft')
  }
  function load(
    k: Example,
    i: number,
    next: Circuit,
    prog: Sketch,
    opened?: Opened & { reference?: LampReference },
  ) {
    ++opening.current
    // Only a fresh board switch can capture a press. A saved project or
    // worksheet must never inherit evidence from the bench it replaced.
    setReference(
      !opened && next.board === 'c3' && popup === 'migration' && carry ? measuredUno : opened?.reference,
    )
    if (c.board !== next.board) {
      // Keep the exact draft, executable, inputs and history even if this tab
      // cannot write to IndexedDB. Returning opens a copy with power off.
      rememberBoard({
        project: snapshot().project,
        program,
        timeline: withSettings(timeline, f.inputs),
        recording: capture,
        entry: undefined,
        unsaved,
        walkthrough,
        meter,
        scope,
        reference,
      })
    }
    reset()
    setWalkthrough(!!opened?.walkthrough)
    showHelp(false)
    keepDraft(undefined)
    updateSteps({ events: 0 })
    mode('select')
    select('')
    P(null)
    setKey(k)
    SetTimeline(opened?.timeline ?? begin(next))
    Name(opened?.project.name ?? examples[k])
    Slot(session(opened))
    number(Math.max(0, i))
    Record(opened?.recording)
    Program(prog)
    Draft(opened?.project.source ?? prog.source)
    setMeter(
      opened?.meter ??
        initialMeter(next, matchesLesson(lessons[i], k, next.board) ? lessons[i].meter : undefined),
    )
    setScope(opened?.scope ?? {})
    move(frameView(next))
    View('Bench')
    Tab(opened?.walkthrough ? buildTab : lessonTab(i, k, next.board))
    Bounce(k === 'bounce' || k === 'debounce')
    changeChatter(false)
    if (narrow()) {
      Side(false)
      Right(false)
    }
    window.history.replaceState(
      null,
      '',
      `?lab=${Math.max(0, i) + 1}${opened?.walkthrough ? '&build=1' : ''}`,
    )
  }
  // Resolve both files before replacing the bench. Closing the progress
  // dialog invalidates a late response, even if a new request has started.
  async function whenReady<T>(
    item: T | Promise<T>,
    apply: (value: T) => void,
    failed = (_err: unknown) =>
      'Could not load the sketch. Check offline files in Lab settings and try again.',
  ) {
    const ticket = ++opening.current
    if (item instanceof Promise) P('opening')
    let ready: T
    try {
      ready = await item
    } catch (err) {
      if (ticket === opening.current) {
        P(null)
        Message(failed(err))
      }
      return
    }
    if (ticket !== opening.current) return
    P(null)
    apply(ready)
  }
  function startExample(i: number, k = lessons[i].key, experiment?: Experiment) {
    const run = experiment?.build()
    const next = run?.circuit ?? example(k, lessons[i].board)
    void whenReady(firmware(k, next.board), (prog) =>
      beforeOpening(next, () => {
        load(k, i, next, prog)
        if (!run || !experiment) return
        Name(experiment.name)
        if (k === 'open') {
          setTrial({ name: experiment.name, end: run.end })
          Tab(4)
          Big(true)
        }
        playRecording({ initial: run.circuit, events: run.events, end: run.end }, prog.image)
      }),
    )
  }
  function timing() {
    void whenReady(firmware('greenhouse', 'uno'), (original) => {
      setTimingStarter(original)
      P('timing')
    })
  }
  function migrate() {
    const dest = c.board === 'uno' ? 'c3' : 'uno'
    startExample(lessons.findIndex((l) => matchesLesson(l, 'button', dest)))
  }
  function boardDialog() {
    setCarry(true)
    P('migration')
  }
  function returnBoard() {
    if (!previousBoard) return migrate()
    const { project, program, timeline } = previousBoard
    load(project.key, project.lesson, timeline.current, program, previousBoard)
  }
  function editSource(text: string) {
    if (started.current) {
      Record(capture)
      SetTimeline(withSettings(timeline, f.inputs))
      reset()
    }
    Draft(text)
  }
  function install(prog: Sketch, keepReplay = false) {
    reset()
    if (!keepReplay) Record(undefined)
    // Restore can select the same cached object; still reset the editor.
    Program({ ...prog })
    Draft(prog.source)
    showHelp(false)
    propose(undefined)
    P(null)
  }
  function replaceSource(prog: Sketch, keepReplay = false, label?: string) {
    if (stale || (program.origin && (prog.image !== program.image || prog.source !== draft))) {
      propose({ program: prog, keepReplay, label })
      P('replaceSource')
    } else install(prog, keepReplay)
  }
  function importHex(file: File) {
    if (c.board !== 'uno') return
    async function read(): Promise<Sketch> {
      if (file.size > 150000) throw Error('Expected a small Intel HEX image.')
      const image = await file.text()
      parseHex(image)
      return {
        name: `Imported ${file.name}`,
        origin: 'file',
        image,
        source: importedSource,
        hash: await sha(image),
      }
    }
    void whenReady(
      read(),
      (prog) => replaceSource(prog),
      (err) => String(err),
    )
  }
  const capture = f.cycle ? recording(f, origin.current) : record
  const title = name.trim() || examples[key]
  const resultFirmware = profile.teaching
    ? 'Teaching sketch'
    : program.origin
      ? 'Custom HEX'
      : executable(program)
  const measuredUno = useMemo(
    () =>
      key === 'button' && !stale && !f.error
        ? unoReference(c, t, steps, { name: title, firmware: resultFirmware, imageHash })
        : undefined,
    [c, t, steps, title, resultFirmware, imageHash, stale, f.error, key],
  )
  function snapshot(): Work {
    const saved = capture ? replayStart(timeline, capture.initial) : withSettings(timeline, f.inputs)
    return {
      undo: saved.undo,
      redo: saved.redo,
      walkthrough,
      meter,
      scope,
      project: {
        schema: 2,
        name: title,
        key,
        lesson: num,
        circuit: saved.current,
        image: program.image,
        source: draft,
        end: capture?.end ?? 0,
        events: capture?.events ?? [],
      },
    }
  }
  const status = useRecovery(
    slot,
    snapshot,
    timeline,
    program,
    draft,
    name,
    // An accepted serial write can invalidate a paused run without changing
    // any control. Several same-tick changes may also end where they began.
    JSON.stringify([f.inputs, f.log.length, f.replayIssue]),
    f.paused ? f.cycle : !f.cycle && record ? record.end : 0,
    meter,
    scope,
  )
  const edited =
    undo.length || redo.length || capture?.events.length || slot.imported || title !== examples[key]
  const unsaved =
    status !== 'Saved locally' && (stale || program.origin)
      ? 'sketch'
      : status === recoveryFailed && edited
        ? 'circuit'
        : undefined
  const warnOnExit = unsaved || previousBoard?.unsaved
  useEffect(() => {
    if (!warnOnExit) return
    const warn = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [warnOnExit])
  async function save(local: boolean) {
    try {
      const work = snapshot()
      if (local) {
        validateProject(work.project)
        await writer()(work, true)
      } else await downloadProject(work.project)
      close()
      Message(local ? 'Saved to this browser.' : 'Downloaded .cbench project.')
    } catch (err) {
      close()
      Message(String(err))
    }
  }
  function openProject(file?: File, entry?: Entry) {
    async function read() {
      if (file) {
        if (file.size > archiveLimit) throw Error('Bench archive too large')
        const project = await unpack(new Uint8Array(await file.arrayBuffer()))
        return prepare({ project, undo: [], redo: [] })
      }
      const item = entry ?? (await library()).find((item) => item.saved)
      if (!item) throw Error('No saved project in this browser yet.')
      return prepare(await openWork(item), item)
    }
    void whenReady(
      read(),
      (opened) => {
        const { project: p } = opened
        beforeOpening(
          opened.timeline.current,
          () => {
            load(p.key, p.lesson, opened.timeline.current, opened.program, opened)
            Message(
              p.source !== opened.program.source
                ? 'Project opened with a separate source draft. Review it in Code.'
                : 'Project opened. Run or replay from the project menu.',
            )
          },
          opened,
        )
      },
      (err) =>
        `Could not open ${file ? 'file' : 'project'}: ${err instanceof Error ? err.message : 'Invalid project'}`,
    )
  }
  function replay() {
    if (stale) return openCode(true)
    if (!capture) return
    reset()
    close()
    SetTimeline(replayStart(timeline, capture.initial))
    playRecording(capture, program.image)
  }
  const buttons = c.parts.filter((p) => p.kind === 'button')
  function testContacts(experiment: Experiment) {
    testPattern(experiment, buttons[0])
  }
  function testPattern(experiment: Experiment, button: Part, earlier?: LatencyHistory) {
    if (stale) return openCode(true)
    const { events, end } = experiment.build()
    // Release the tested switch, keep dial and latch positions, and run
    // the new input schedule on the current revision without a wiring edit.
    const current = withSettings(timeline, f.inputs)
    const initial = current.current.parts.find((p) => p.id === button.id)?.setting
      ? {
          ...current.current,
          parts: current.current.parts.map((p) => (p.id === button.id ? { ...p, setting: 0 } : p)),
        }
      : current.current
    reset()
    close()
    mode('select')
    select('')
    View('Bench')
    if (earlier) setLatencyBefore(earlier)
    Tab(earlier ? 1 : 10)
    if (narrow() && !earlier) {
      Side(false)
      Right(false)
    }
    SetTimeline(replayStart(current, initial))
    playRecording({ initial, end, events: events.map((e) => ({ ...e, id: button.id })) }, program.image)
  }
  function playRecording(recording: Recording, image: string) {
    Record(recording)
    if (!boot(recording.initial, image, speed)) return
    origin.current = recording.initial
    post({ type: 'replay', events: recording.events, end: recording.end })
  }
  useEffect(() => {
    const button = c.parts.find((p) => p.kind === 'button')
    const part = c.parts.find((p) => p.id === selected)
    function keys(e: KeyboardEvent) {
      if (!popup && (e.metaKey || e.ctrlKey) && e.code === 'KeyS') {
        e.preventDefault()
        if (!e.repeat) void save(!e.shiftKey)
        return
      }
      if (
        popup ||
        view === 'Code' ||
        (e.target as Element)?.closest(
          'input,textarea,select,[contenteditable=true],.terminal pre,.byteList,.uartBits',
        ) ||
        (e.code === 'Space' &&
          (e.target as Element)?.closest(
            '[role=switch],.rotor,.encoderPad,.turnPad,.diagnostics,.guide .fault,.checkCircuit,.contactInstrument button,.climateInstrument button,.reviewChanges,.partValue,.inputRange,.readingGuide,summary,.continuity,.testOhms,.allParts,.moreTools,.buildStep,.buildTab,.compareBoards,.quickCompare,.boardComparison button',
          ))
      )
        return
      if (e.code === 'Space' && button) {
        e.preventDefault()
        if (!e.repeat) press(button.id, true, 'Space')
      }
      if ((e.metaKey || e.ctrlKey) && (e.code === 'KeyZ' || e.code === 'KeyY')) {
        e.preventDefault()
        history(e.code === 'KeyZ' && !e.shiftKey)
      } else if (e.repeat) return
      else if (e.key === 'Escape') {
        mode('select')
        select('')
      } else if (e.code === 'KeyR' && !e.ctrlKey && !e.metaKey) {
        if (kind) Angle((x) => (x + 1) % 4)
        else if (part && tool === 'select') adjust(part, 0, 0, 1)
      } else if (e.key.startsWith('Arrow') && view === 'Bench' && tool === 'select' && part && !kind) {
        e.preventDefault()
        adjust(
          part,
          Number(e.key === 'ArrowRight') - Number(e.key === 'ArrowLeft'),
          Number(e.key === 'ArrowDown') - Number(e.key === 'ArrowUp'),
        )
      } else if (e.key === 'Delete' || e.key === 'Backspace') remove()
      else if (e.code === 'KeyW') place('wire')
      else if (e.code === 'Home') move(frameView(c))
    }
    window.addEventListener('keydown', keys)
    return () => {
      window.removeEventListener('keydown', keys)
    }
  })
  const close = () => P(null)
  const cameraName =
    Object.entries(cameras).find(
      ([, x]) => x.tilt === camera.tilt && x.turn === camera.turn && x.zoom === camera.zoom,
    )?.[0] ??
    Object.entries(cameras).find(([, x]) => x.tilt === camera.tilt && x.turn === camera.turn)?.[0] ??
    'Orbit'
  const dividing = onLesson && (key === 'divider' || key === 'loaded')
  const charging = onLesson && key === 'rc'
  const bridging = onLesson && key === 'bridge'
  const filtering = onLesson && key === 'filter'
  const dimming = onLesson && profile.teaching && key === 'pwm'
  const printing = onLesson && profile.teaching && key === 'print'
  const shifting = onLesson && profile.teaching && key === 'shift'
  function inspectByte(index: number) {
    scopeRef.current?.inspectByte(index)
    if (narrow()) Right(false)
  }
  function openLessonGuide() {
    Side(false)
    Inspect(false)
    Right(true)
  }
  const latency = onLesson && key === 'latency'
  const comparing = onLesson && lesson.board === 'c3' && key === 'button'
  const canCompare = c.board === 'uno' && key === 'button'
  const lampLesson = key === 'button' || key === 'open' || key === 'reverse'
  const checkingContacts = c.board === 'uno' && (key === 'bounce' || key === 'debounce')
  const customLamp = key === 'empty' && c.parts.some((p) => p.kind === 'button')
  const checkCircuit =
    (!trial || trial.choice) && (checkingContacts || lampLesson || customLamp)
      ? () => P('check')
      : undefined
  const probe: ProbeAction = ([positive, negative], branch, current = false, flipped = false) => {
    close()
    View('Bench')
    mode('select')
    select('')
    if (narrow()) {
      Side(false)
      Right(false)
    }
    Big(innerHeight <= 600)
    Tab(3)
    const next = { positive, negative, branch: branch ?? meter.branch, current, flipped }
    focusProbes(meterTerminals(next, paths))
    setMeter(next)
  }
  function byName(from: string, to = '') {
    prefill([from, to])
    highlight(from)
    Message('')
    P('connect')
  }
  function wire([from, to]: [string, string]) {
    place('wire')
    byName(from, to)
  }
  function build(step: BuildStep) {
    place(step.kind)
    if (step.colour) Colour(step.colour)
    byName(step.pins[0], step.kind === 'wire' ? step.pins[1] : '')
  }
  const powered = starting || !!f.cycle || running
  function logReading(text: string, what?: string) {
    if (appendReading(num, text)) Message('Temporary notes · download from Notebook before reloading.')
    else if (what) Message(`${what} added to Lab ${labNumber(num)} notes.`)
  }
  const readingTools = { pending: starting || updating, stale, log: logReading }
  const continuity: ContinuityTools | undefined = hiddenMetal
    ? {
        powered,
        active: tab === 3 && !meter.current ? [meter.positive, meter.negative] : undefined,
        test(pins = [meter.positive, meter.negative]) {
          if (powered) powerOff()
          probe(pins)
        },
        wire,
      }
    : undefined
  const testOhms = continuity && view === 'Bench' && !stale && !starting
  const ohmsLabel = powered ? 'Power off and return to continuity' : 'Test continuity'
  const powerState = starting ? 'Starting…' : running ? 'Running' : f.cycle ? 'Paused' : 'Power off'
  const elapsed = (f.cycle / 16e6).toFixed(3)
  const rate = f.rate ? `${f.rate.toFixed(2)}×` : 'Measuring…'
  const speedSelect = (
    <select
      aria-label="Simulation speed"
      value={speed}
      onChange={(e) => {
        const next = Number(e.target.value)
        Speed(next)
        post({ type: 'speed', speed: next })
      }}
    >
      {[0.01, 0.1, 0.25, 0.5, 1, 2].map((n) => (
        <option key={n} value={n}>
          {n}×
        </option>
      ))}
    </select>
  )
  const historyButtons = (
    <>
      <button
        disabled={!undo.length}
        title="Undo"
        aria-label="Undo"
        aria-keyshortcuts="Control+z Meta+z"
        aria-description={`${undo.length} edits available`}
        onClick={() => history(true)}
      >
        <Undo2 />
        {undo.length > 0 && <small aria-hidden>{undo.length}</small>}
      </button>
      <button
        disabled={!redo.length}
        title="Redo"
        aria-label="Redo"
        aria-keyshortcuts="Control+y Control+Shift+z Meta+Shift+z"
        aria-description={`${redo.length} edits available`}
        onClick={() => history(false)}
      >
        <Redo2 />
        {redo.length > 0 && <small aria-hidden>{redo.length}</small>}
      </button>
    </>
  )
  const con = () => byName(pending)
  const menu = (id: Popup, contents: ReactNode) =>
    popup === id && (
      <>
        <div className="scrim" onClick={close} />
        <div className="menu">{contents}</div>
      </>
    )
  return (
    <main
      className={`${side ? 'hasParts' : ''} ${right ? 'hasGuide' : ''} ${tab < 0 ? 'collapsed' : ''} ${big ? 'expanded' : ''} ${high ? 'contrast' : ''}`}
    >
      <header>
        <div className="brand">
          <img src="./mark.svg" alt="" />
          CircuitBench
        </div>
        <div className="project">
          <button onClick={() => P('project')} title="Projects and examples">
            <FolderOpen />
            <span>{title}</span>
            <ChevronDown />
          </button>
        </div>
        <div className={'transport' + (testOhms ? ' testing' : '')}>
          {testOhms && (
            <button
              className="testOhms"
              title={ohmsLabel}
              aria-label={ohmsLabel}
              onClick={() => continuity.test()}
            >
              <span>{powered ? 'Power off → Ω' : 'Test continuity'}</span>
              <span>{powered ? 'Off → Ω' : 'Test Ω'}</span>
            </button>
          )}
          {stale ? (
            <button
              className="run reviewChanges"
              aria-label="Review changes"
              title="How to run my changes"
              onClick={() => openCode(true)}
            >
              <CodeXml /> Review
            </button>
          ) : starting ? (
            <button className="run starting" disabled aria-busy="true">
              Starting…
            </button>
          ) : (
            <button
              className={`run ${running ? 'pause' : ''}`}
              onClick={() => run()}
              title={testOhms ? (running ? 'Pause' : 'Run') : undefined}
              aria-label={running ? 'Pause' : 'Run'}
            >
              {running ? <Pause fill="currentColor" /> : <Play fill="currentColor" />}
              {!testOhms && (running ? 'Pause' : 'Run')}
            </button>
          )}
          <button
            disabled={stale || starting}
            aria-description={stale ? 'Review source changes first' : undefined}
            title={advanced ? 'Step one instruction' : 'Step 1 ms'}
            onClick={() => run('step')}
          >
            <StepForward />
          </button>
          <button title="Reset and power off" onClick={powerOff}>
            <RotateCcw />
          </button>
          {speedSelect}
          <span className="timer">{elapsed.padStart(6, '0')} s</span>
        </div>
        <div className="rightControls">
          <div className="dropdown">
            <button onClick={() => P('level')} title="Learning complexity">
              <FlaskConical />
              {level}
              <ChevronDown />
            </button>
            {menu(
              'level',
              levels.map((s) => (
                <button
                  key={s}
                  onClick={() => {
                    chooseLevel(s)
                    close()
                  }}
                >
                  {s}
                  {level === s && <Check />}
                </button>
              )),
            )}
          </div>
          <button title="Lab notebook" className="notebtn" onClick={() => P('notebook')}>
            <BookOpen />
            <span>Notebook</span>
          </button>
          <button title="Lab settings" onClick={() => P('settings')}>
            <Settings2 />
          </button>
        </div>
      </header>
      {side && (
        <Parts
          firstGuide={firstGuide}
          plan={plan}
          chosen={tool === 'wire' ? 'wire' : kind}
          onPick={place}
          close={() => Side(false)}
          take={
            view === 'Bench'
              ? (kind, id, x, y, touch) => {
                  mode('select')
                  if (narrow()) Side(false)
                  bench.current?.take(kind, id, x, y, touch)
                }
              : undefined
          }
        />
      )}
      <section className="workspace">
        <div className="viewRow">
          <button
            className={'showSide ' + (side ? 'mobileOnly' : '')}
            title="Components"
            onClick={() => {
              Side(!side)
              if (narrow()) Right(false)
            }}
          >
            <PanelLeftOpen />
          </button>
          <nav>
            {[
              ['Bench', Box],
              ['Schematic', Network],
              ['Code', CodeXml],
            ].map(([name, Icon]) => (
              <button
                key={String(name)}
                className={view === name ? 'active' : ''}
                onClick={() => (name === 'Code' ? openCode() : View(String(name)))}
                aria-label={name === 'Code' ? 'Code' : undefined}
                aria-description={name === 'Code' ? modeLabel : undefined}
                title={name === 'Code' ? modeLabel : undefined}
              >
                <Icon />
                {name === 'Code' ? (
                  <span className="codeTab">
                    <span>Code</span>
                    <small>{modeLabel}</small>
                    <small>{profile.teaching ? 'Teach' : services.uno ? 'Build' : 'HEX'}</small>
                  </span>
                ) : (
                  String(name)
                )}
              </button>
            ))}
          </nav>
          {view === 'Schematic' && <div className="dock">{historyButtons}</div>}
          {view === 'Bench' && (
            <div className="angles">
              <div className="dropdown">
                <button title="Camera view" onClick={() => P('view')}>
                  <Layers3 />
                  <span>{cameraName}</span>
                  <ChevronDown />
                </button>
                {menu(
                  'view',
                  Object.keys(cameras).map((name) => (
                    <button
                      key={name}
                      onClick={() => {
                        move(frameView(c, name))
                        close()
                      }}
                    >
                      {name}
                      {name === cameraName && <Check />}
                    </button>
                  )),
                )}
              </div>
            </div>
          )}
          <button
            className={'showGuide ' + (right ? 'mobileOnly' : '')}
            title="Lab guide and inspector"
            onClick={() => {
              Right(!right)
              if (narrow()) Side(false)
            }}
          >
            <PanelRightOpen />
          </button>
        </div>
        {view === 'Bench' ? (
          <>
            <Bench
              ref={bench}
              flat={flat}
              stripFor={popup === 'connect' ? lit : undefined}
              goals={
                !powered && !popup && (right ? !inspect : tab === buildTab) && tab !== 3
                  ? plan?.next?.pins
                  : undefined
              }
              probes={tab === 3 && !kind && tool !== 'wire' ? meterTerminals(meter, paths) : leads}
              {...{
                c,
                t,
                frame: f,
                running,
                camera,
                move,
                tool,
                select,
                press,
                set,
                socket,
                mark,
                seat,
                edit,
                moving,
                follow,
                selected,
                pending,
                kind,
                angle,
                bends,
                colour,
                showNets: nets,
                setHover: Hover,
                contact,
                turn,
                quickTurn: !right,
              }}
              bend={(p) => Bends((bs) => [...bs.slice(0, 11), p])}
            />
            {kind || tool === 'wire' || tool === 'probe' ? (
              <div className="taskBar">
                <span>
                  {kind
                    ? `${moving ? 'Move ' + moving : 'Place ' + catalogue[kind][0]} · first lead`
                    : tool === 'probe'
                      ? `Place ${tip === 'positive' ? '+' : '−'} probe`
                      : pending
                        ? `${pending} → choose end`
                        : 'Select first socket'}
                </span>
                {kind ? (
                  <button onClick={() => Angle((x) => (x + 1) % 4)}>Rotate {angle * 90}°</button>
                ) : tool === 'wire' ? (
                  <Palette value={colour} pick={Colour} />
                ) : tool === 'probe' ? (
                  <button
                    title="Change active probe"
                    onClick={() => setTip(tip === 'positive' ? 'negative' : 'positive')}
                  >
                    <ArrowLeftRight />
                  </button>
                ) : null}
                <button onClick={con}>By name</button>
                <button title="Cancel" onClick={() => mode('select')}>
                  <X />
                </button>
              </div>
            ) : null}
            <div className="viewportBase">
              <div className="zoom">
                <button
                  title="Zoom out"
                  onClick={() => move({ ...camera, zoom: Math.max(0.48, camera.zoom / 1.2) })}
                >
                  <Minus />
                </button>
                <span>{Math.round(camera.zoom * 100)}%</span>
                <button
                  title="Zoom in"
                  onClick={() => move({ ...camera, zoom: Math.min(5, camera.zoom * 1.2) })}
                >
                  <Plus />
                </button>
                <button title="Home view" onClick={() => move(frameView(c))}>
                  <Scan />
                </button>
              </div>
              <div className="dock">
                {tools.map(([id, name, Icon]) => (
                  <button
                    key={id}
                    title={name}
                    className={tool === id && !kind ? 'active' : ''}
                    onClick={() => mode(id)}
                  >
                    <Icon />
                  </button>
                ))}
                <i />
                {historyButtons}
              </div>
            </div>
          </>
        ) : view === 'Schematic' ? (
          <Schematic c={c} t={t} f={f} pick={select} />
        ) : (
          <Code
            program={program}
            draft={draft}
            compiler={services.uno}
            blank={key === 'empty' && program.name === 'ButtonLamp'}
            help={help}
            showHelp={showHelp}
            compiled={(prog) => {
              install(prog)
              keepDraft(undefined)
              Message(
                c.board === 'c3' ? 'Teaching sketch applied.' : `Compiled · ${prog.hash.slice(0, 12)}`,
              )
            }}
            write={editSource}
            board={c.board}
            examples={() => P('sketches')}
            load={() => input.current?.click()}
            reset={() => void whenReady(firmware(key, c.board), (starter) => replaceSource(starter))}
            revert={() => replaceSource(program, true)}
            recover={
              previousDraft !== undefined
                ? () => {
                    editSource(previousDraft)
                    Program({ ...program })
                    keepDraft(undefined)
                  }
                : undefined
            }
          />
        )}
      </section>
      {right && (
        <Guide
          key={num}
          {...{
            c,
            t,
            f,
            select,
            selected,
            edit,
            lesson,
            num,
            inspect,
            press,
            steps,
            lastCheck,
            firstGuide,
            plan,
            build,
            powerOff,
            powered,
            continuity,
            running,
            set,
            contact,
            encoder: { turn, chatter, changeChatter },
            advanced,
            remove,
          }}
          tab={Inspect}
          trial={trial}
          checkCircuit={checkCircuit}
          investigate={(id) => {
            chooseIssue(id)
            Tab(4)
            if (tool === 'probe') mode('select')
            if (narrow()) Right(false)
            if (innerHeight <= 600) Big(true)
          }}
          open={() => P('notebook')}
          shifting={
            shifting
              ? {
                  ...readingTools,
                  step: (until) => {
                    scopeRef.current?.inspectSpi()
                    run({ until })
                  },
                  inspect: (config, start) => {
                    scopeRef.current?.inspectSpi(config, start)
                    if (narrow()) Right(false)
                  },
                  serial: () => {
                    scopeRef.current?.serialHex()
                    if (narrow()) Right(false)
                  },
                }
              : undefined
          }
          printing={
            printing
              ? {
                  ...readingTools,
                  active: printedLine,
                  choose: choosePrintedLine,
                  step: () => {
                    Tab(1)
                    run({ until: f.cycle + 16000 })
                  },
                  inspect: inspectByte,
                }
              : undefined
          }
          ledc={
            dimming
              ? {
                  ...readingTools,
                  source: program.image,
                  load: (source) => replaceSource(teachingProgram(source)),
                  stepTo: (until) => run({ until }),
                  mark: (start, end) => {
                    if (!scopeRef.current?.markInterval(start, end))
                      return Message('Interval no longer visible. Pause and measure again.')
                    if (narrow()) Right(false)
                  },
                }
              : undefined
          }
          bridge={bridging ? { ...readingTools, probe, step: () => run('step') } : undefined}
          latency={
            latency
              ? {
                  ...readingTools,
                  standard: imageHash === buttonLampHash,
                  before: latencyBefore ?? {},
                  restart: testPattern,
                  inspect: inspectByte,
                  mark: ({ rise, write }) => {
                    if (!scopeRef.current?.markInterval(rise, write))
                      return Message('Outside the scope window. Restart the timing trial.')
                    if (narrow()) Right(false)
                  },
                }
              : undefined
          }
          filter={
            filtering
              ? {
                  ...readingTools,
                  standard: imageHash === dialHash,
                  before: filterBefore,
                  stepTo: (until) => run({ until }),
                  mark: ({ rise, next }) => {
                    if (!scopeRef.current?.markInterval(rise, next))
                      return Message('Period no longer visible. Pause and measure again.')
                    if (narrow()) Right(false)
                  },
                }
              : undefined
          }
          driver={
            driver
              ? {
                  ...readingTools,
                  pairs: driver,
                  marked,
                  mark: (channel) => {
                    View('Bench')
                    mode('select')
                    select('')
                    Tab(0)
                    Big(false)
                    focusProbes(channel)
                    if (narrow()) {
                      Side(false)
                      Right(false)
                    }
                  },
                  swap: (channel) => {
                    const [pin, ref] = driver[channel]
                    const overrides = scope.overrides?.slice() ?? []
                    overrides[channel] = [ref, pin]
                    setScope({ ...scope, overrides })
                  },
                  restore: scope.overrides?.length
                    ? () => setScope({ ...scope, overrides: undefined })
                    : undefined,
                }
              : undefined
          }
          charging={
            charging
              ? {
                  ...readingTools,
                  standard: imageHash === readA0Hash,
                  stepTo: (until) => run({ until }),
                  mark: (tick) => {
                    if (!scopeRef.current?.markVoltage('A0', tick))
                      return Message('Outside the scope window. Reset and repeat the charge.')
                    if (narrow()) Right(false)
                  },
                }
              : undefined
          }
          divider={
            dividing
              ? {
                  ...readingTools,
                  ...divider,
                  predict: (prediction) => {
                    setDivider({ prediction })
                    run('step')
                  },
                  measure: (branch) =>
                    branch
                      ? probe([meter.positive, meter.negative], branch.part.id, true, branch.reversed)
                      : probe(['A0', 'GND']),
                }
              : undefined
          }
          mixer={
            onLesson && (key === 'mixer' || key === 'driver')
              ? {
                  ...readingTools,
                  measure: (branch) => probe([meter.positive, meter.negative], branch, true),
                }
              : undefined
          }
          sampling={
            onLesson && lesson.sweep
              ? {
                  ...readingTools,
                  step:
                    profile.teaching && !running
                      ? () => run({ until: f.cycle + 12 * 16000 })
                      : undefined,
                  show: (index) => {
                    chooseAdc(index)
                    Tab(5)
                    if (tool === 'probe') mode('select')
                    if (narrow()) Right(false)
                    if (innerHeight <= 600) Big(true)
                  },
                }
              : undefined
          }
          compare={canCompare ? boardDialog : undefined}
          comparison={
            comparing
              ? {
                  reference,
                  revision: imageHash.slice(0, 12),
                  sketch: program.image,
                  stale,
                  returnName: previousBoard?.project.name,
                  back: returnBoard,
                  log: (text) => logReading(text, 'Comparison'),
                }
              : undefined
          }
          close={() => Right(false)}
          rotate={(p) => adjust(p, 0, 0, 1)}
          step={(id) => {
            const p = c.parts.find((p) => p.id === id)!
            place(p.kind)
            Moving(id)
          }}
          changeLab={() => startExample((num + 1) % lessons.length)}
        />
      )}
      <Instruments
        key={`${key}${c.board}${epoch}`}
        scopeRef={
          charging || filtering || dimming || latency || printing || shifting ? scopeRef : undefined
        }
        firstGuide={firstGuide}
        quickBuild={
          compactPlan && (
            <BuildInstruction
              plan={compactPlan}
              powered={powered}
              powerOff={powerOff}
              place={build}
              select={select}
            />
          )
        }
        quickHold={
          (firstGuide || (comparing && level === 'Guided')) &&
          !right &&
          view === 'Bench' &&
          (!compactPlan || (powered && tab !== buildTab)) &&
          buttons[0] && (
            <>
              <Hold id={buttons[0].id} press={press} running={running} f={f} lamp={c} />
              {!compactPlan && (
                <button
                  className="quickCompare"
                  aria-label="Compare boards"
                  title="Compare boards"
                  onClick={() => {
                    if (!comparing) return boardDialog()
                    Side(false)
                    Inspect(false)
                    Right(true)
                  }}
                >
                  <ArrowLeftRight />
                  <span>Compare</span>
                </button>
              )}
            </>
          )
        }
        {...{ c, f, t, tab, advanced, big, select, armed, issue, chooseIssue, trial, setTrial }}
        starting={starting}
        openDial={onLesson && lesson.adc && profile.teaching ? openLessonGuide : undefined}
        quickGuide={
          (dimming || printing || shifting) && (!right || inspect) && view === 'Bench' ? (
            <button
              className="quickGuide"
              aria-label={printing ? 'Byte guide' : shifting ? 'SPI guide' : 'PWM controls'}
              onClick={openLessonGuide}
            >
              {printing ? (
                'Byte guide'
              ) : shifting ? (
                'SPI guide'
              ) : (
                <>
                  PWM<span>controls</span>
                </>
              )}
            </button>
          ) : undefined
        }
        adcIndex={adcIndex}
        chooseAdc={chooseAdc}
        stale={stale}
        checkCircuit={checkCircuit}
        lastCheck={lastCheck}
        lampLesson={lampLesson}
        replays={() => P('notebook')}
        environment={
          key === 'greenhouse' && c.board === 'uno' ? { set, contact, timing, initialScan } : undefined
        }
        contacts={
          lesson.contacts && lesson.key === key && c.board === 'uno'
            ? (selection) => {
                const pair = Promise.all([firmware('bounce', 'uno'), firmware('debounce', 'uno')])
                void whenReady(pair, (programs) => {
                  setSwitchStudy({ ...selection, programs })
                  P('switches')
                })
              }
            : undefined
        }
        probe={probe}
        hash={imageHash}
        logReading={logReading}
        show={(n) => {
          Tab(n)
          if (n !== 3 && tool === 'probe') mode('select')
          if (n < 0 || n === buildTab) Big(false)
          else if (innerHeight <= 600) Big(true)
        }}
        multimeter={{
          meter,
          paths,
          select,
          repair: focus ? lastCheck?.repair : undefined,
          wire,
          continuity: right ? undefined : continuity,
          tip: tool === 'probe' ? tip : undefined,
          change(next) {
            if (next.current && tool === 'probe') mode('select')
            if (focus) focusProbes(meterTerminals(next, paths))
            setMeter(next)
          },
          place(which) {
            View('Bench')
            focusProbes(undefined)
            mode('probe')
            setTip(which)
            if (narrow()) {
              Side(false)
              Right(false)
            }
          },
        }}
        send={(text) => post({ type: 'send', text })}
        trigger={(request) => {
          Arm(request)
          post({ type: 'trigger', request })
        }}
        preset={onLesson ? lesson.scope : undefined}
        scope={scope}
        configure={(change) => setScope((prev) => ({ ...prev, ...change }))}
        interruptReplays={
          lesson.key === key && lesson.interrupts && c.board === 'uno' ? () => P('notebook') : undefined
        }
        expand={() => {
          if (tab < 0) Tab(0)
          Big(!big)
        }}
      />
      <footer>
        <div className="dropdown">
          <button onClick={() => P('board')} title="Select board" aria-label={profile.name}>
            <Cpu />
            <span className="boardName">{profile.name}</span>
            <span className="boardShort">{profile.short}</span>
            <ChevronDown />
          </button>
          {menu(
            'board',
            <>
              {(Object.keys(profiles) as Circuit['board'][]).map((board) => (
                <button key={board} onClick={() => (board === c.board ? close() : boardDialog())}>
                  {profiles[board].name}
                  {profiles[board].teaching ? ' · Teaching' : ''}
                  {board === c.board && <Check />}
                </button>
              ))}
              {services.c3 && (
                <button
                  onClick={() => {
                    if (running) run()
                    P('native')
                  }}
                >
                  Native C3 · pad test
                </button>
              )}
            </>,
          )}
        </div>
        <span className={'power ' + (running ? 'on' : '')} aria-live="polite">
          <i />
          {powerState}
        </span>
        <span>{profile.engine}</span>
        <button className="footCode" onClick={() => openCode()} title={program.name}>
          <FileCode2 />
          <span>
            {stale ? 'Edited · ' : ''}
            {executable(program)}
          </span>
        </button>
        <span className="spacer" />
        {status && (
          <button
            className={'saveState' + (status.startsWith('Not') ? ' failed' : '')}
            title={status}
            onClick={() => P('project')}
          >
            {status.startsWith('Not') ? <CircleAlert /> : status === 'Saving…' ? <Save /> : <Check />}
            <span>{status}</span>
          </button>
        )}
        <span className="partCount">{hover || inventory(c)}</span>
        {running && <span>{f.rate ? `${rate} actual` : rate}</span>}
        <div className="buildLinks">
          <a
            className="buildTag"
            href={revision ? `${repo}/commit/${revision}` : `${repo}/releases`}
            title={`CircuitBench ${version}${buildTag ? ` · View build ${buildTag}` : ''}`}
            target="_blank"
            rel="noreferrer"
          >
            {version}
            {buildTag && <span>{buildTag}</span>}
          </a>
          <a href={repo} target="_blank" rel="noreferrer">
            GitHub ↗
          </a>
        </div>
      </footer>
      {(message || f.error) && !popup && (
        <button
          className="toast"
          onClick={() => {
            Message('')
            if (f.error) reset()
          }}
        >
          {message || f.error}
          <X />
        </button>
      )}
      {popup === 'notebook' && (
        <Modal wide close={close} title="Lab notebook">
          <Notebook
            num={num}
            resume={onLesson ? close : undefined}
            result={() => P('result')}
            start={(i, experiment) => startExample(i, lessons[i].key, experiment)}
            contactTest={
              lesson.contacts && c.board === 'uno'
                ? {
                    program: program.name,
                    run: testContacts,
                    unavailable: stale
                      ? 'Rebuild or import the edited sketch before testing it.'
                      : buttons.length !== 1
                        ? 'Fit exactly one pushbutton to test this bench.'
                        : undefined,
                  }
                : undefined
            }
          />
        </Modal>
      )}
      {popup === 'result' && onLesson && (
        <Modal wide close={close} title="One-page result">
          <ResultSheet
            {...{ num, c, t, f, meter, paths, stale, imageHash }}
            pending={starting || updating}
            driver={driver}
            bridge={bridging}
            printing={printing}
            shifting={shifting}
            filter={filtering && imageHash === dialHash ? { before: filterBefore } : undefined}
            latency={latency && imageHash === buttonLampHash ? (latencyBefore ?? {}) : undefined}
            charging={charging && imageHash === readA0Hash}
            divider={dividing ? (divider ?? {}) : undefined}
            press={steps.press?.response ?? steps.light}
            earlier={!steps.press?.response}
            reference={comparing ? reference : undefined}
            firmware={resultFirmware}
            build={buildTag ? `${version} · ${buildTag}` : version}
            worksheet={() => P('notebook')}
            resume={close}
          />
        </Modal>
      )}
      {popup === 'opening' && (
        <Modal
          title="Opening project"
          close={() => {
            ++opening.current
            close()
          }}
        >
          <p className="modalBody" role="status">
            Checking the source and firmware…
          </p>
        </Modal>
      )}
      {popup === 'sketches' && profile.teaching && (
        <Modal title="ESP32-C3 examples" close={close}>
          <TeachingExamples
            starter={key}
            loaded={stale ? undefined : program.image}
            apply={(source, name) => replaceSource(teachingProgram(source), false, name)}
          />
        </Modal>
      )}
      {popup === 'replaceSource' && replacement && (
        <Modal
          title="Replace source?"
          close={() => {
            propose(undefined)
            close()
          }}
        >
          <div className="modalBody replaceSource">
            <p>
              This replaces the {stale ? 'edited draft' : 'current program'} with{' '}
              {replacement.label ?? executable(replacement.program)}.
              {replacement.program.origin === 'file' && ' Imported HEX has no verified source.'} Download
              your source to keep it after leaving this project.
            </p>
            <div className="examples">
              <button
                onClick={() => {
                  propose(undefined)
                  close()
                }}
              >
                Keep editing
              </button>
              <button onClick={() => download('Sketch.ino', draft)}>Download source</button>
            </div>
            <button
              className="action danger"
              onClick={() => {
                keepDraft(draft)
                install(replacement.program, replacement.keepReplay)
              }}
            >
              Replace source
            </button>
          </div>
        </Modal>
      )}
      {popup === 'leaveDraft' && leaving && (
        <Modal
          title={`Leave unsaved ${leaving.kind}?`}
          close={() => {
            setLeaving(undefined)
            close()
          }}
        >
          <UnsavedWork
            project={leaving.project}
            kind={leaving.kind}
            cancel={() => {
              setLeaving(undefined)
              close()
            }}
            proceed={() => {
              setLeaving(undefined)
              leaving.proceed()
            }}
          />
        </Modal>
      )}
      {popup === 'timing' && timingStarter && (
        <Modal wide close={close} title="Sensor timing">
          <Sampling
            starter={timingStarter}
            c={c}
            inputs={f.inputs}
            lesson={num}
            replay={(build, circuit, run, title) =>
              beforeOpening(circuit, () => {
                load('greenhouse', num, circuit, build)
                Name(title)
                focusScan(run.scans[3].tick)
                playRecording({ initial: circuit, end: run.end, events: run.applied }, build.image)
              })
            }
          />
        </Modal>
      )}
      {popup === 'switches' && switchStudy && (
        <Modal wide close={close} title="Compare sketches">
          <SwitchComparison
            study={switchStudy}
            circuit={c}
            lesson={num}
            hash={imageHash}
            replay={(key, experiment) =>
              startExample(
                lessons.findIndex((l) => l.key === key),
                key,
                experiment,
              )
            }
          />
        </Modal>
      )}
      {popup === 'check' && (
        <Modal wide close={close} title={checkingContacts ? 'Debounce check' : 'Button & LED check'}>
          <LampCheck
            circuit={c}
            program={program}
            hash={imageHash}
            checked={checked}
            probe={probe}
            lesson={num}
            stale={stale}
            replay={checkingContacts ? (i) => testContacts(contactClass.experiments[i]) : undefined}
          />
        </Modal>
      )}
      {popup === 'native' && (
        <Modal close={close} title="Native C3 · IO5 to IO4">
          <NativePads />
        </Modal>
      )}
      {popup === 'project' && (
        <Modal wide title="Projects & examples" close={close}>
          <ProjectLibrary num={num} current={onLesson ? key : undefined} start={startExample}>
            <label>
              Project name
              <input
                value={name}
                maxLength={80}
                placeholder={examples[key]}
                onChange={(e) => Name(e.target.value)}
              />
            </label>
            <p className="saveInfo">
              {status || 'Autosave starts on your first edit'} · {undo.length} undo · {redo.length} redo
            </p>
            <div className="examples">
              <button onClick={() => save(true)}>Save in browser</button>
              <button onClick={() => openProject()}>Open saved bench</button>
              <button onClick={() => save(false)}>Export .cbench</button>
              <button onClick={() => projectFile.current?.click()}>Import .cbench</button>
            </div>
            {capture && (
              <ReplayControl
                capture={capture}
                image={program.image}
                imageHash={imageHash}
                stale={stale}
                replay={replay}
              />
            )}
            {stale && (
              <>
                <p>
                  Edited source ·{' '}
                  {c.board === 'c3'
                    ? 'Apply your sketch'
                    : services.uno
                      ? 'Compile or import a HEX'
                      : 'Import a rebuilt Uno HEX'}{' '}
                  before replay.
                </p>
                <button className="action" onClick={() => openCode(true)}>
                  How to run my changes
                </button>
                <button className="action" onClick={() => replaceSource(program, true)}>
                  Use saved {c.board === 'uno' ? 'HEX' : 'teaching sketch'}
                </button>
              </>
            )}
            {f.replayIssue && <ReplayUnavailable issue={f.replayIssue} />}
            <SaveGuide
              resetProbes={() => {
                setMeter(initialMeter(c, onLesson ? lesson.meter : undefined))
                setScope({ scale: scope.scale })
                focusProbes(undefined)
                setTip('positive')
                close()
                Message('Restored suggested meter and scope probes.')
              }}
            />
            <LocalBenches
              saving={status === 'Saving…'}
              open={(entry) => openProject(undefined, entry)}
              removed={(id) => {
                if (window.history.state?.circuitbench === id) {
                  window.history.replaceState(null, '')
                  Slot(session())
                }
              }}
            />
          </ProjectLibrary>
        </Modal>
      )}
      {popup === 'migration' && (
        <Modal title="Change board" close={close}>
          <div className="modalBody boardChange">
            {previousBoard && previousBoard.project.circuit.board !== c.board && (
              <button className="action returnBoard" onClick={returnBoard}>
                Return to {profiles[previousBoard.project.circuit.board].name} ·{' '}
                {previousBoard.project.name}
              </button>
            )}
            <p>Start a fresh Button & LED circuit with these pins:</p>
            <div className="kv">
              Uno R3 · 5 V<strong>ESP32-C3 · 3.3 V</strong>
            </div>
            <div className="kv">
              D2 / PD2 · button<strong>IO5 / MTDI</strong>
            </div>
            <div className="kv">
              D8 / PB0 · lamp<strong>IO4 / MTMS</strong>
            </div>
            {c.board === 'uno' && (
              <div className="referenceChoice">
                {measuredUno && (
                  <label>
                    <input
                      type="checkbox"
                      checked={carry}
                      onChange={(e) => setCarry(e.target.checked)}
                    />
                    <span>
                      Use my Uno press · {measuredUno.ohms} Ω ·{' '}
                      <b>{(measuredUno.light.amps * 1000).toFixed(3)} mA</b>
                    </span>
                  </label>
                )}
                <p>
                  {measuredUno && carry
                    ? measuredUno.earlier
                      ? 'Lab 16 will use the earlier press that lit the LED.'
                      : 'Lab 16 will show this reading beside your C3 press.'
                    : 'Lab 16 will use an Uno example: 1 kΩ, 2 V LED, 2.899 mA.'}{' '}
                  The C3 starts with its own wiring and a 1 kΩ resistor.
                </p>
              </div>
            )}
            <details>
              <summary>C3 teaching interpreter · model limits</summary>
              <p>
                Try the IO5 button and IO4 lamp in Lab 16, the 12-bit IO0 dial in Lab 30, the IO4 LEDC
                dimmer in Lab 31, UTF-8 output in Lab 32 or SPI bit order in Lab 33. Use Projects and
                examples to find each starter. Timing follows teaching events.
              </p>
              <p>
                JTAG is assumed inactive. No native GPIO, radios, boot straps or addressable RGB control.
                Uno HEX files cannot run on the C3.
              </p>
            </details>
            <p>
              This tab keeps your wiring, sketch and history. Select this board again to return with
              power off.
            </p>
            <button className="run" onClick={migrate}>
              Load {c.board === 'uno' ? 'C3 teaching model' : 'Uno firmware'}
            </button>
          </div>
        </Modal>
      )}
      {popup === 'connect' && (
        <Modal
          title={kind ? 'Place component' : tool === 'probe' ? 'Probe socket' : 'Connect sockets'}
          close={close}
        >
          <SocketPicker
            {...{ c, t, kind, angle, moving, message }}
            initial={names}
            probe={tool === 'probe'}
            highlight={(pin) => {
              highlight(pin)
              Message('')
            }}
            submit={(start, end) => {
              if (kind || tool === 'probe' ? socket(start) : connect(start, end)) {
                close()
                if (plan && tool !== 'probe') {
                  select('')
                  if (narrow() || !right) Tab(buildTab)
                }
              }
            }}
          />
        </Modal>
      )}
      {popup === 'settings' && (
        <Modal title="Lab settings" close={close}>
          <div className="modalBody">
            <div className="playbackSettings">
              <label>
                Learning mode
                <select value={level} onChange={(e) => chooseLevel(e.target.value)}>
                  {levels.map((k) => (
                    <option key={k}>{k}</option>
                  ))}
                </select>
              </label>
              <label>Simulation speed{speedSelect}</label>
              <dl>
                <div>
                  <dt>Simulated time</dt>
                  <dd role="timer" title={`${f.cycle} ticks`}>
                    {f.cycle && f.cycle < 16000 ? `${f.cycle / 16} µs` : `${elapsed} s`}
                  </dd>
                </div>
                <div>
                  <dt>Actual speed</dt>
                  <dd>{running ? rate : powerState}</dd>
                </div>
              </dl>
              <p>Run and replay target {speed * 1000} ms per real second. Step size stays fixed.</p>
            </div>
            <label>
              <input type="checkbox" checked={bounce} onChange={(e) => Bounce(e.target.checked)} />{' '}
              Pushbutton bounce · 6.36 ms
            </label>
            <label>
              <input type="checkbox" checked={nets} onChange={(e) => Nets(e.target.checked)} /> Show
              connected sockets
            </label>
            <label>
              <input type="checkbox" checked={follow} onChange={(e) => Follow(e.target.checked)} /> Bring
              jumper ends on the same strips when moving a part
            </label>
            <label>
              <input type="checkbox" checked={high} onChange={(e) => High(e.target.checked)} /> Classroom
              contrast
            </label>
            <label>
              <input type="checkbox" checked={flat} onChange={(e) => graphics(e.target.checked)} />{' '}
              Lightweight 2D bench · no WebGL
            </label>
            <OfflineFiles />
            <p>
              Drag parts, jumper ends or either board. Shift-drag a part to bring its jumpers. Drag the
              mat to pan, right-drag to orbit. Pinch or scroll to zoom.
            </p>
            <p>
              While running, drag the centre of a dial or sensor up or right to increase its value. Drag
              its rim to move it. Pause to lift from anywhere.
            </p>
            <p>
              Arrows · nudge selection, W · wire, R · rotate part, Space · hold button, Home · fit, Esc ·
              cancel. Ctrl/⌘ Z · undo, Ctrl/⌘ Shift Z · redo (500 edits). Ctrl/⌘ S · save in this
              browser, Ctrl/⌘ Shift S · export .cbench. Circuit edits pause the CPU and discharge
              capacitors.
            </p>
            <button className="action" onClick={con}>
              <Zap />
              Connect by name
            </button>
            <a href={repo + '/blob/main/capabilities.json'} target="_blank" rel="noreferrer">
              Model coverage and evidence ↗
            </a>
          </div>
        </Modal>
      )}
      <input
        hidden
        type="file"
        ref={input}
        accept=".hex"
        onChange={(e) => {
          const file = e.target.files?.[0]
          if (file) void importHex(file)
          e.target.value = ''
        }}
      />
      <input
        hidden
        type="file"
        ref={projectFile}
        accept=".cbench"
        onChange={(e) => {
          const file = e.target.files?.[0]
          if (file) void openProject(file)
          e.target.value = ''
        }}
      />
    </main>
  )
}
const root = createRoot(document.getElementById('root')!)
function LessonUnavailable() {
  const [busy, setBusy] = useState(false)
  async function retry() {
    setBusy(true)
    await start()
    setBusy(false)
  }
  return (
    <div className="launch">
      <section>
        <img src="./mark.svg" width="42" height="42" alt="" />
        <h1>
          Lab {String(firstLab + 1).padStart(2, '0')} · {lessons[firstLab].name}
        </h1>
        <p role="alert">
          The sketch could not be loaded or verified. Reconnect and try again, or open the built-in
          button circuit.
        </p>
        <div className="launchActions">
          <button className="run" disabled={busy} onClick={retry}>
            <RotateCcw /> {busy ? 'Checking…' : 'Try again'}
          </button>
          <a href="?lab=1">Open Lab 01</a>
        </div>
        <OfflineFiles />
      </section>
    </div>
  )
}
async function start() {
  let notice: string | undefined
  const initial = await restore(initialUrl).catch(() => {
    notice = 'Could not restore local work. Open Projects to load a copy.'
    return undefined
  })
  try {
    const lesson = lessons[firstLab]
    const first = initial?.program ?? (await firmware(lesson.key, lesson.board ?? 'uno'))
    root.render(<App initial={initial} first={first} notice={notice} />)
  } catch {
    // Never put another circuit under the requested worksheet's address.
    root.render(<LessonUnavailable />)
  }
}
void start()
enableOffline('./sw.js')
