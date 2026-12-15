import type { Project } from '../schema/project'
import { displayCommon, example } from '../topology/examples'
import { chatterUs, phaseTicks } from '../topology/encoder'
import { bounceUs } from '../topology/button'

export type Experiment = {
  name: string
  build: () => Pick<Project, 'circuit' | 'end' | 'events'>
}
export type Classroom = {
  prompt: string
  experiments: Experiment[]
  zip?: string
  pdf?: string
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

// Identical requested deadlines for both sketches. Replays schedule every
// contact explicitly; the live switch's bounce setting never doubles them.
function presses(name: string, ms: number[], noisy = true): Experiment {
  return {
    name,
    build() {
      const offsets = noisy ? [0, ...bounceUs] : [0]
      return {
        circuit: example('button'),
        events: ms.flatMap((at, n) =>
          offsets.map((us, i) => ({
            id: 'SW1',
            cycle: (at * 1000 + us) * 16,
            value: 1 - ((n + i) % 2),
          })),
        ),
        // Leave time for the last edge and the slower UART to finish.
        end: (ms.at(-1)! + 100) * 16000,
      }
    },
  }
}

export const contactClass: Classroom = {
  prompt:
    'Labs 08 and 09 use the same five input schedules. Compare D2, the sketch on D8 and an ideal filter. How many times does each change? In 05 the button closes twice for 19.5 ms. Will both presses count?',
  experiments: [
    presses('01 Clean', [45, 100], false),
    presses('02 Bounce', [45, 100]),
    presses('03 Short tap', [30, 42]),
    presses('04 Double', [30, 76, 120, 178]),
    presses('05 Phase test', [29, 48.5, 90, 109.5], false),
  ],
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
