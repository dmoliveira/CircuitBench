import { buttonCircuit, profiles, type Board, type Circuit, type Kind, type Part, type Wire } from '.'
import shiftC3 from '../../fixtures/circuits/shift-c3.json'

export const examples = {
  button: 'Button & LED',
  open: 'Broken return',
  reverse: 'Reversed LED',
  first: 'First light',
  divider: 'Voltage divider',
  loaded: 'Loaded divider',
  rc: 'RC charging',
  pot: 'Analogue dial',
  pwm: 'PWM dimmer',
  light: 'Light sensor',
  heat: 'Temperature sensor',
  bounce: 'Contact bounce',
  debounce: 'Debounced button',
  blink: 'Blink',
  serial: 'Serial echo',
  print: 'Serial bytes',
  mixer: 'RGB colour mixer',
  switches: 'Switch divider',
  driver: 'Measure a GPIO driver',
  bridge: 'Wheatstone bridge',
  latency: 'Serial latency',
  sample: 'ADC sample and hold',
  filter: 'PWM low-pass filter',
  shift: 'SPI shift register',
  thermometer: 'I²C thermometer',
  hexDial: 'Hex display',
  turns: 'Rotary encoder',
  busy: 'Polling vs interrupts',
  greenhouse: 'Greenhouse dashboard',
  empty: 'Blank bench',
}
export type Example = keyof typeof examples
function part(id: string, kind: Kind, value: number, ...pins: string[]): Part {
  return { id, kind, value, pins }
}
// The original display lab and its polarity change share the same routes.
export function displayCommon(anode: boolean): Wire {
  return {
    id: 'W9',
    pins: [anode ? 'i2' : 'GND', 'a16'],
    colour: anode ? '#ed473e' : '#414b58',
    bends: anode
      ? [
          [5, 8],
          [5, -23],
          [22, -37],
          [40, -32],
        ]
      : [
          [-43, -41],
          [27, -41],
          [45, -26],
        ],
  }
}
export function example(key: Example, board: Board = 'uno'): Circuit {
  // Only build supported fresh starters. Never reinterpret saved Uno wiring.
  if (board === 'c3') {
    if (key === 'print') return { board, parts: [], wires: [] }
    if (key === 'shift') return structuredClone(shiftC3 as Circuit)
    if (key === 'pot') {
      return {
        board,
        parts: [part('RV1', 'pot', 10000, 'h8', 'h14', 'h20')],
        wires: [
          {
            id: 'W1',
            pins: ['3V3', 'j8'],
            colour: '#f3503a',
            bends: [
              [-48, -29],
              [15, -29],
            ],
          },
          {
            id: 'W2',
            pins: ['GND5', 'j20'],
            colour: '#394452',
            bends: [
              [-32, 32],
              [51, 32],
            ],
          },
          {
            id: 'W3',
            pins: ['IO0', 'j14'],
            colour: '#42c7fd',
            bends: [
              [-25, 10],
              [32, 16],
            ],
          },
        ],
      }
    }
    if (key !== 'button' && key !== 'pwm') throw Error('No C3 starter for this circuit')
    const c = structuredClone(buttonCircuit)
    c.board = board
    if (key === 'pwm') {
      c.parts = c.parts.filter((p) => p.kind !== 'button')
      c.wires = c.wires.filter((w) => w.id === 'W1' || w.id === 'W2')
    }
    for (const wire of c.wires) {
      if (wire.pins[0] === profiles.uno.input) wire.pins[0] = profiles.c3.input
      if (wire.pins[0] === profiles.uno.output) wire.pins[0] = profiles.c3.output
    }
    return c
  }
  if (key === 'print') throw Error('Use the C3 board for teaching prints')
  if (key === 'sample') return example('rc')
  const c = structuredClone(buttonCircuit)
  const w = (a: string, b: string, colour: string, bends?: number[][]) =>
    c.wires.push({ id: 'W' + (c.wires.length + 1), pins: [a, b], colour, ...(bends ? { bends } : {}) })
  if (key === 'turns' || key === 'busy') {
    c.parts = [
      part('ENC1', 'encoder', 0.1, 'e8', 'e10', 'e12'),
      part('R1', 'resistor', 1000, 'c18', 'c24'),
      part('LED1', 'led', 2, 'e24', 'e26'),
    ]
    c.wires = []
    w('D2', 'a8', '#ffae39', [
      [-10, -25],
      [11, -25],
      [22, -21],
    ])
    w('D3', 'a12', '#53bffa', [
      [-14, -30],
      [19, -30],
      [34, -23],
    ])
    w('GND', 'a10', '#394452', [
      [-39, -35],
      [11, -35],
      [27, -26],
    ])
    w('D8', 'a18', '#ed5343', [
      [-28, -39],
      [29, -39],
      [50, -27],
    ])
    if (key === 'busy')
      w('c26', 'h26', '#394452', [
        [81, -10],
        [81, 10],
      ])
    else w('d26', 'f26', '#394452')
    w('GND2', 'j26', '#394452', [
      [-23, 37],
      [51, 37],
      [70, 26],
    ])
    if (key === 'busy') {
      // Two independent LED paths, one on each side of the centre gap.
      c.parts.push(
        part('R2', 'resistor', 1000, 'i16', 'i24'),
        { ...part('LED2', 'led', 2.9, 'f24', 'f26'), colour: '#17c98a' },
        part('DS1', 'dip', 0.1, 'e3', 'f3', 'e6', 'f6'),
      )
      w('D9', 'a16', '#2bba89', [
        [-33, -43],
        [32, -43],
        [44, -29],
      ])
      w('e16', 'f16', '#2bba89')
      w('D4', 'a3', '#b994ed', [
        [-17, -19],
        [6, -19],
      ])
      w('D5', 'a6', '#eb88bf', [
        [-21, -22],
        [10, -22],
      ])
      w('j3', 'j6', '#394452')
      w('GND3', 'i3', '#394452', [
        [-13, 30],
        [8, 25],
      ])
    }
  }
  if (key === 'hexDial' || key === 'greenhouse') {
    // Pin order is e d COM c dp / b a COM f g. Both banks of four
    // resistors sit outside the lens, one current limiter per die.
    c.parts = [
      part('DIS1', 'digit', 2, 'g14', 'g15', 'g16', 'g17', 'g18', 'd18', 'd17', 'd16', 'd15', 'd14'),
      part('R1', 'resistor', 1000, 'a23', 'a17'),
      part('R2', 'resistor', 1000, 'b24', 'b18'),
      part('R3', 'resistor', 1000, 'j23', 'j17'),
      part('R4', 'resistor', 1000, 'j9', 'j15'),
      part('R5', 'resistor', 1000, 'i8', 'i14'),
      part('R6', 'resistor', 1000, 'a9', 'a15'),
      part('R7', 'resistor', 1000, 'b8', 'b14'),
      part('R8', 'resistor', 1000, 'i24', 'i18'),
    ]
    c.wires = []
    w('D3', 'b23', '#ef9251', [
      [-17, -32],
      [52, -32],
      [63, -23],
    ])
    w('D2', 'a24', '#f6bd45', [
      [-13, -28],
      [53, -28],
      [65, -23],
    ])
    w('A2', 'i23', '#84ca69', [
      [-12, 33],
      [49, 33],
      [62, 20],
    ])
    w('A1', 'i9', '#65cbb7', [
      [-17, 36],
      [18, 36],
      [29, 22],
    ])
    w('A0', 'j8', '#57b8ee', [
      [-21, 39],
      [15, 39],
      [25, 23],
    ])
    w('D4', 'b9', '#948ce9', [
      [-21, -29],
      [16, -29],
      [27, -22],
    ])
    w('D5', 'a8', '#cb80de', [
      [-25, -33],
      [12, -33],
      [24, -25],
    ])
    w('A3', 'j24', '#e67398', [
      [-9, 29],
      [51, 29],
      [65, 20],
    ])
    c.wires.push(displayCommon(false))
    if (key === 'greenhouse') {
      // Both sensors are high-side. Each switch breaks only the return
      // of its own 10 kΩ reference, leaving the ADC pulled up to 5 V.
      c.parts.push(
        part('LDR1', 'ldr', 10000, 'h2', 'h4'),
        part('NTC1', 'ntc', 10000, 'c2', 'c4'),
        part('R9', 'resistor', 10000, 'f4', 'f10'),
        part('R10', 'resistor', 10000, 'e4', 'e10'),
        { ...part('DS1', 'dip', 0.1, 'e26', 'f26', 'e29', 'f29'), setting: 3 },
      )
      w('5V', 'j2', '#ed473e', [
        [-30, 29],
        [4, 26],
        [10, 21],
      ])
      w('e2', 'f2', '#ed473e')
      w('A4', 'j4', '#ffae39', [
        [-8, 23],
        [9, 21],
      ])
      w('A5', 'a4', '#53bffa', [
        [-5, 18],
        [2, 9],
        [2, -14],
        [8, -21],
        [15, -21],
      ])
      w('j10', 'j26', '#ffae39', [
        [39, 24],
        [60, 24],
        [71, 20],
      ])
      w('a10', 'a29', '#53bffa', [
        [43, -24],
        [67, -24],
        [78, -21],
      ])
      w('a26', 'j29', '#394452', [
        [78, -15],
        [88, -8],
        [88, 10],
        [82, 16],
      ])
      w('GND2', 'i29', '#394452', [
        [-25, 44],
        [57, 44],
        [79, 27],
      ])
      return c
    }
    c.parts.push(part('RV1', 'pot', 10000, 'g2', 'g4', 'g6'), part('S1', 'toggle', 0.1, 'e28', 'f28'))
    w('A5', 'j16', '#99a2ab', [
      [-6, 26],
      [26, 26],
      [45, 19],
    ])
    w('5V', 'j2', '#ed473e', [
      [-30, 31],
      [3, 29],
      [10, 20],
    ])
    w('A4', 'j4', '#ffae39', [
      [-10, 21],
      [8, 18],
    ])
    w('GND2', 'j6', '#394452', [
      [-27, 28],
      [9, 26],
      [20, 19],
    ])
    w('D6', 'a28', '#88b7fa', [
      [-22, -37],
      [53, -37],
      [76, -27],
    ])
    w('GND3', 'j28', '#394452', [
      [-24, 43],
      [51, 43],
      [77, 25],
    ])
  }
  if (key === 'thermometer') {
    // R1 and R2 supply the only high drives on the bus. S1 controls
    // the chip address independently of the controller's DIP settings.
    c.parts = [
      part('U1', 'cbt', 0x48, 'f16', 'f17', 'f18', 'f19', 'e19', 'e18', 'e17', 'e16'),
      part('R1', 'resistor', 4700, 'b18', 'b24'),
      part('R2', 'resistor', 4700, 'd19', 'd25'),
      part('R3', 'resistor', 10000, 'j16', 'j22'),
      part('DS1', 'dip', 0.1, 'e4', 'f4', 'e7', 'f7'),
      part('S1', 'toggle', 0.1, 'e11', 'f11'),
    ]
    c.wires = []
    w('SDA', 'a18', '#53c8f9', [
      [-53, -35],
      [-36, -38],
      [30, -38],
      [49, -33],
    ])
    w('SCL', 'a19', '#ffac24', [
      [-58, -39],
      [-35, -43],
      [34, -43],
      [54, -35],
    ])
    w('5V', 'g22', '#ef4939', [
      [-31, 35],
      [48, 35],
      [89, 26],
      [89, 9],
      [70, 5],
    ])
    w('GND2', 'h19', '#394452')
    w('a24', 'a25', '#ef4939')
    w('c25', 'i22', '#ef4939', [
      [81, -7],
      [83, 4],
      [78, 12],
    ])
    w('h22', 'i18', '#ef4939')
    w('D2', 'a4', '#af84e2', [
      [-12, -20],
      [7, -20],
    ])
    w('D3', 'a7', '#8585e6', [
      [-15, -24],
      [12, -24],
    ])
    w('i11', 'h16', '#5ad49d')
    w('j4', 'j7', '#394452')
    w('i7', 'a11', '#394452', [
      [29, 9],
      [30, -7],
    ])
    w('GND3', 'i4', '#394452', [
      [-14, 28],
      [9, 26],
    ])
  }
  if (key === 'shift') {
    // Pin 1 is the dotted corner, on f16. Active-low mode straps
    // share D2/D3 with the two DIP contacts and their MCU pull-ups.
    c.parts = [
      part('U1', 'cb8', 0x96, 'f16', 'f17', 'f18', 'f19', 'e19', 'e18', 'e17', 'e16'),
      part('DS1', 'dip', 0.1, 'e4', 'f4', 'e7', 'f7'),
      part('S1', 'toggle', 0.1, 'e11', 'f11'),
    ]
    c.wires = []
    w('D13', 'a19', '#ffac24', [
      [-44, -42],
      [36, -42],
      [55, -34],
    ])
    w('D10', 'a16', '#54bdec', [
      [-36, -31],
      [36, -31],
      [47, -27],
    ])
    w('D11', 'a17', '#24ae86', [
      [-38, -34.5],
      [36, -34.5],
      [50, -29],
    ])
    w('D12', 'a18', '#d562a2', [
      [-41, -38],
      [36, -38],
      [52, -32],
    ])
    w('5V', 'j18', '#ef4939')
    w('GND2', 'j19', '#394452')
    w('D2', 'a4', '#af84e2', [
      [-12, -20],
      [7, -20],
    ])
    w('D3', 'a7', '#8585e6', [
      [-15, -24],
      [12, -24],
    ])
    w('D4', 'a11', '#f48456', [
      [-18, -28],
      [21, -28],
    ])
    w('c4', 'i16', '#af84e2', [
      [8, -8],
      [8, 6],
      [15, 11],
      [43, 11],
    ])
    w('c7', 'h17', '#8585e6', [
      [23, -9],
      [27, -4],
      [27, 5],
      [32, 8],
    ])
    w('j4', 'j7', '#394452')
    w('i7', 'i11', '#394452')
    w('j11', 'i19', '#394452', [
      [39, 21],
      [57, 20],
    ])
  }
  if (key === 'filter') {
    // S1 bypasses only R2. R1 stays in series with D9 at both settings.
    // The blue jumper crosses the trench so A1 can probe C1 directly.
    c.parts = [
      part('R1', 'resistor', 1000, 'c6', 'c12'),
      part('R2', 'resistor', 9000, 'b12', 'b18'),
      part('C1', 'capacitor', 1, 'c18', 'c22'),
      { ...part('S1', 'toggle', 0.1, 'e12', 'e15'), setting: 1 },
      part('RV1', 'pot', 10000, 'h6', 'h10', 'h14'),
    ]
    c.wires = []
    w('D9', 'a6', '#ffac24')
    w('GND', 'a22', '#394452', [
      [-20, -32],
      [12, -32],
      [58, -29],
    ])
    w('a15', 'a18', '#ac7aee')
    w('e18', 'f18', '#54bdec')
    w('5V', 'j6', '#f3503a')
    w('GND2', 'j14', '#394452')
    w('A0', 'j10', '#10b36f')
    w('A1', 'j18', '#54bdec', [
      [-5, 32],
      [26, 32],
      [50, 26],
    ])
  }
  if (key === 'mixer' || key === 'driver') {
    c.parts = [
      part('DS1', 'dip', 0.1, 'e4', 'f4', 'e7', 'f7'),
      part('S1', 'toggle', 0.1, 'e12', 'f12'),
      part('RGB1', 'rgb', 2, 'e21', 'e22', 'e23', 'e24'),
      part('R1', 'resistor', 1000, 'b15', 'b21'),
      part('R2', 'resistor', 1000, 'c17', 'c23'),
      part('R3', 'resistor', 1000, 'b30', 'b24'),
    ]
    c.wires = []
    w('D2', 'a4', '#ee9366')
    w('D3', 'a7', '#52dcb4')
    w('D4', 'a12', '#7ac9ff')
    w('GND2', 'j4', '#394452')
    w('i4', 'i7', '#394452')
    w('j7', 'j12', '#394452')
    w('D8', 'a15', '#f3503a')
    w('D9', 'a17', '#10b36f')
    w('D10', 'a30', '#2283ef')
    w('GND', 'a22', '#394452')
  }
  if (key === 'switches') {
    c.parts = [
      part('DS1', 'dip', 0.1, 'e9', 'f9', 'e12', 'f12'),
      part('R1', 'resistor', 20000, 'h9', 'h17'),
      part('R2', 'resistor', 10000, 'j12', 'j17'),
      part('R3', 'resistor', 10000, 'i17', 'i23'),
    ]
    c.wires = []
    w('5V', 'a9', '#f3503a', [
      [-33, 32],
      [-6, 29],
      [0, 13],
      [1, -13],
      [10, -22],
      [26, -22],
    ])
    w('b9', 'b12', '#f3503a')
    w('GND2', 'j23', '#394452')
    w('A0', 'g17', '#42c7fd')
  }
  if (key === 'bridge') {
    // Two horizontal dividers. R5 bridges their midpoints across the
    // trench. Closing S1 puts R6 in parallel with the lower right arm.
    c.parts = [
      part('R1', 'resistor', 1000, 'b9', 'b15'),
      part('R2', 'resistor', 1000, 'c15', 'c21'),
      part('R3', 'resistor', 1000, 'i9', 'i15'),
      part('R4', 'resistor', 1000, 'h15', 'h21'),
      part('R5', 'resistor', 1000, 'd15', 'g15'),
      part('R6', 'resistor', 1000, 'b27', 'b21'),
      part('S1', 'toggle', 0.1, 'f27', 'e27'),
    ]
    c.wires = []
    w('5V', 'j9', '#ef4939')
    w('GND2', 'j21', '#37404b')
    w('e9', 'f9', '#ef4939')
    w('e21', 'f21', '#37404b')
    w('A0', 'a15', '#ffac24', [
      [-18, 28],
      [-3, 18],
      [0, -13],
      [14, -26],
      [41, -25],
    ])
    w('A1', 'j15', '#54bdec')
    w('f15', 'h27', '#956fe2', [
      [49, 1],
      [67, 1],
    ])
  }
  if (key === 'open') c.wires.splice(1, 1)
  if (key === 'latency') {
    // A latch lets students hold D2 low for exactly one paused step.
    c.parts[2] = part('S1', 'toggle', 0.1, 'i22', 'i25')
  }
  if (key === 'reverse') c.parts[1].pins.reverse()
  if (['first', 'blink', 'pwm'].includes(key)) {
    c.parts.pop()
    c.wires.splice(2)
    c.wires[0].pins[0] = key === 'first' ? '5V' : key === 'pwm' ? 'D9' : 'D8'
  }
  if (['divider', 'loaded', 'rc', 'pot', 'light', 'heat', 'pwm'].includes(key)) {
    const pwm = key === 'pwm'
    if (!pwm) {
      c.wires = []
      c.parts = []
    }
    w('5V', 'j8', '#f3503a')
    w(pwm ? 'GND2' : 'GND', 'j20', '#394452')
    w('A0', 'j14', '#42c7fd')
    if (key === 'pot' || pwm) c.parts.push(part('RV1', 'pot', 10000, 'h8', 'h14', 'h20'))
    else {
      c.parts.push(
        part(
          key === 'light' ? 'LDR1' : key === 'heat' ? 'NTC1' : 'R1',
          key === 'light' ? 'ldr' : key === 'heat' ? 'ntc' : 'resistor',
          key === 'rc' ? 1000 : 10000,
          'f8',
          'f14',
        ),
      )
      c.parts.push(
        key === 'rc'
          ? part('C1', 'capacitor', 1, 'g14', 'g20')
          : part('R2', 'resistor', 10000, 'g14', 'g20'),
      )
      if (key === 'loaded') c.parts.push(part('R3', 'resistor', 10000, 'i14', 'i20'))
    }
  }
  if (key === 'empty' || key === 'serial') {
    c.wires = []
    c.parts = []
  }
  return c
}
