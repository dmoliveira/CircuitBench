import type { Project } from '../schema/project'
import { displayCommon, example } from '../topology/examples'
import { chatterUs, phaseTicks } from '../topology/encoder'
import { contactEnd, contactPatterns, contactsAt } from './contacts'

export type Experiment = {
  name: string
  build: () => Pick<Project, 'circuit' | 'end' | 'events'>
}
export type Classroom = {
  prompt: string
  experiments: Experiment[]
  zip?: string
  pdf?: string
  workbookHint?: string
}

// The same compiled ButtonLamp sketch sees the same press in every case.
// Stop with the button held so the learner can measure both LED terminals.
function lamp(name: string, wiring: 'button' | 'open' | 'reverse' | 'strip'): Experiment {
  return {
    name,
    build() {
      const circuit = example(wiring === 'strip' ? 'button' : wiring)
      if (wiring === 'strip') {
        circuit.parts.find((p) => p.id === 'LED1')!.pins = ['c12', 'e12']
        circuit.wires.find((w) => w.id === 'W2')!.pins = ['GND', 'a12']
      }
      return { circuit, events: [{ id: 'SW1', cycle: 1600000, value: 1 }], end: 1920001 }
    },
  }
}

export const lampClass: Classroom = {
  prompt:
    'Try the reference, then three mysteries. The same button closes at 100 ms. Each run pauses with D8 high. Probe the LED, return to Diagnostics and choose a diagnosis to reveal the evidence. Log each result before starting the next case.',
  experiments: [
    lamp('01 Reference', 'button'),
    lamp('02 Mystery A', 'reverse'),
    lamp('03 Mystery B', 'open'),
    lamp('04 Mystery C', 'strip'),
  ],
}

// Match repeated Guided 1 ms steps. Each step stops on an instruction
// boundary; the eleven- and twelve-step starts are seven clocks past nominal.
export const latencyStarts = [
  { ms: 1, cycle: 16000 },
  { ms: 11, cycle: 176007 },
  { ms: 12, cycle: 192007 },
] as const
export const latencyClass: Classroom = {
  prompt:
    'Close S1 for 1 ms. Does seeing UP mean the transmitter is free? Start with one replay, then use the guide to compare other start times on the same circuit.',
  experiments: latencyStarts.map(({ ms, cycle }) => ({
    name: `S1 at ${ms} ms`,
    build: () => ({
      circuit: example('latency'),
      events: [
        { id: 'S1', cycle, value: 1 },
        { id: 'S1', cycle: cycle + 16000, value: 0 },
      ],
      end: 400000,
    }),
  })),
}

const switches =
  'https://github.com/dmoliveira/CircuitBench/releases/download/switches-08-09/CircuitBench-Switches'
export const contactClass: Classroom = {
  zip: `${switches}-Classroom.zip`,
  pdf: `${switches}.pdf`,
  workbookHint:
    'Extract the ZIP and run `Compare.ipynb` next to `Data` for all ten recordings. To use one recording below, copy its CSV beside this notebook as `debounce.csv`.',
  prompt:
    'Labs 08 and 09 use the same five input schedules. Compare D2, the sketch on D8 and an ideal filter. How many times does each change? In 05 the button closes twice for 19.5 ms. Will both presses count?',
  experiments: contactPatterns.map((pattern) => ({
    name: pattern.name,
    build() {
      return {
        circuit: example('button'),
        events: pattern.ms.flatMap((_, n) =>
          contactsAt(pattern, n).map((edge) => ({ id: 'SW1', ...edge })),
        ),
        end: contactEnd(pattern),
      }
    },
  })),
}

// Recorded control changes, in Uno ticks. Never substitute the expected
// readings: the worker reruns the same HEX on each circuit from power-on.
function display(name: string, anode: boolean, fault: boolean): Experiment {
  return {
    name,
    build() {
      const circuit = example('hexDial')
      if (anode) {
        circuit.parts[0].kind = 'digitCA'
        circuit.wires = circuit.wires.map((w) => (w.id === 'W9' ? displayCommon(true) : w))
      }
      if (fault) circuit.wires = circuit.wires.filter((w) => w.id !== 'W7')
      return {
        circuit,
        end: 7060814,
        events: [
          { cycle: 1297605, id: 'RV1', value: 9 },
          { cycle: 2553607, id: 'RV1', value: 97 },
          { cycle: 3606408, id: 'RV1', value: 53 },
          { cycle: 4736009, id: 'S1', value: 1 },
          { cycle: 6024012, id: 'S1', value: 0 },
        ],
      }
    },
  }
}

const release = 'https://github.com/dmoliveira/CircuitBench/releases/download/lab-26/CircuitBench-Lab26'
export const displayClass: Classroom = {
  prompt:
    'Run 01, then 02. Both turn the dial and flip S1 at the same times. When they pause, compare Serial, the digit and the current through g. Can you repair 02 with one jumper? Repeat with 03 and 04.',
  experiments: [
    display('01 Reference', false, false),
    display('02 Find the fault', false, true),
    display('03 Common anode', true, false),
    display('04 Extra challenge', true, true),
  ],
  zip: `${release}-Classroom.zip`,
  pdf: `${release}.pdf`,
  workbookHint: 'Put the extracted `traces` folder next to this notebook to compare each pair below.',
}

// Same brush deadlines across runs, even when the DIP setting changes the
// executing instructions. The longer 12 ms experiment starts its first edge
// at 4 ms so that the foreground reads every third phase for three clicks.
function busy(name: string, mask: number, bounce = false, open = false): Experiment {
  return {
    name,
    build() {
      const circuit = example('busy')
      circuit.parts.find((p) => p.id === 'DS1')!.setting = mask
      if (open) circuit.wires = circuit.wires.filter((w) => w.id !== 'W8')
      const long = mask === 3
      const events = Array.from({ length: long ? 12 : 4 }, (_, i) => {
        const cycle = (long ? 0 : 16000) + (i + 1) * phaseTicks
        return (bounce ? [0, ...chatterUs] : [0]).map((us, j) => ({
          id: 'ENC1',
          cycle: cycle + us * 16,
          value: i + 1 - (j % 2),
        }))
      }).flat()
      return { circuit, events, end: (long ? 60 : 32) * 16000 }
    },
  }
}

export const busyClass: Classroom = {
  prompt:
    'Compare 01 and 02. Only the loop delay changes. Which input changes get a marker on D10 and D11? Try 03 and 04 to catch a skipped state and a reversal. In 05 look for bounce. In 06 both counts agree, so why is the green LED dark?',
  experiments: [
    busy('01 Busy · 18 ms', 0),
    busy('02 Quick · 1 ms', 1),
    busy('03 Skip · 8 ms', 2),
    busy('04 Alias · 12 ms', 3),
    busy('05 Bounce · 1 ms', 1, true),
    busy('06 Dark LED · 1 ms', 1, false, true),
  ],
}

// Set the environment, not the ADC or display. DS1 breaks the two
// independent 10 kΩ returns. Times are requested in microseconds.
type ClimateChange = [number, 'LDR1' | 'NTC1' | 'DS1', number]
function climate(name: string, ms: number, changes: ClimateChange[], openBar = false): Experiment {
  return {
    name,
    build() {
      const circuit = example('greenhouse')
      if (openBar) circuit.wires = circuit.wires.filter((w) => w.id !== 'W7')
      return {
        circuit,
        events: changes.map(([us, id, value]) => ({ cycle: us * 16, id, value })),
        end: ms * 16000,
      }
    },
  }
}
const loss: ClimateChange[] = [
  [55000, 'DS1', 2],
  [75000, 'LDR1', 500],
  [75000, 'NTC1', 35],
]
const restored: ClimateChange[] = [...loss, [95000, 'DS1', 3]]
export const greenhouseClass: Classroom = {
  prompt:
    'Try 03 and 04. Which ADC input reaches a rail? How many good scans does it take to get a number back? In 05 interrupt the recovery. In 06 compare the two hold times. In 07 the same sketch runs as in 04. Does the glass match Serial?',
  experiments: [
    climate(
      '01 Sunrise',
      230,
      [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000].map((lux, i) => [
        i ? 30000 + i * 20000 : 10000,
        'LDR1',
        lux,
      ]),
    ),
    climate('02 Heat memory', 150, [
      [10000, 'LDR1', 500],
      [10000, 'NTC1', 32],
      [50000, 'NTC1', 34],
      [70000, 'NTC1', 35],
      [90000, 'NTC1', 32],
      [110000, 'NTC1', 30],
      [130000, 'NTC1', 32],
    ]),
    climate('03 Lost light', 130, loss),
    climate('04 Reconnected', 130, restored),
    climate('05 Interrupted', 170, [...restored, [115000, 'DS1', 1], [135000, 'DS1', 3]]),
    climate('06 Between reads', 130, [
      [48000, 'DS1', 0],
      [55000, 'DS1', 3],
      // Both returns open between the A4 and A5 holds, then close
      // before the next scan. Only one sample sees this second outage.
      [80190, 'DS1', 0],
      [90000, 'DS1', 3],
    ]),
    climate('07 Missing bar', 130, restored, true),
  ],
}
