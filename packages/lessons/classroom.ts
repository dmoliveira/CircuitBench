import type { Project } from '../schema/project'
import { displayCommon, example } from '../topology/examples'

export type Experiment = {
  name: string
  build: () => Pick<Project, 'circuit' | 'end' | 'events'>
}
export type Classroom = {
  prompt: string
  experiments: Experiment[]
  zip: string
  pdf: string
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
