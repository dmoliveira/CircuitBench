import type { Board } from '../topology'
import type { Example } from '../topology/examples'
import {
  type Classroom,
  busyClass,
  contactClass,
  displayClass,
  greenhouseClass,
  lampClass,
  latencyClass,
} from './classroom'
export const labNumber = (i: number) => String(i + 1).padStart(2, '0')
export type Lesson = {
  key: Example
  alternatives?: Example[]
  board?: Board
  name: string
  level: 'Beginner' | 'Intermediate' | 'Advanced'
  figure?: { image: `${string}.webp` | `${string}.svg`; caption: string }
  question: string
  predict?: string
  test: string
  why: string
  change: string
  serial?: boolean
  adc?: boolean
  sweep?: { id: string; kind: 'pot' | 'ldr' | 'ntc' | 'dip' }
  spi?: boolean
  i2c?: boolean
  quadrature?: boolean
  interrupts?: boolean
  contacts?: boolean
  classroom?: Classroom
  meter?: { pins: [string, string]; branch?: string; follow?: boolean }
  scope?: {
    probes?: [[string, string], [string, string]]
    across?: { channel: 0 | 1; part: string }
    feed?: string
    branch?: string
    period?: string
    logic?: string[]
    msPerDiv?: number
    anchored?: boolean
    channel?: 0 | 1
  }
}
export const lessons: Lesson[] = [
  {
    key: 'button',
    name: 'Button & LED',
    level: 'Beginner',
    question: 'Can you make the LED follow the button?',
    predict: 'Will pressing the switch pull D2 up to 5 V or down to ground?',
    test: 'Choose Run. Hold SW1 on the board, use the Hold control or press Space. Compare D2, D8 and the LED current, then release. In the Lab guide, compare the last light reading with the live current.',
    why: 'The input is active low: the internal pull-up holds D2 high until the closed button connects it to ground. The sketch then drives D8 high.',
    change:
      'Choose Check my circuit in the Lab guide. Disconnect W2 and repeat. Can the D8 timing stay the same while the LED goes dark? Undo and check again.',
  },
  {
    key: 'empty',
    name: 'Hidden metal',
    meter: { pins: ['a10', 'e10'] },
    level: 'Beginner',
    question: 'Which holes share a conductor?',
    predict: 'Which pairs on a bare breadboard will measure zero ohms, and which will be open?',
    test: 'Leave the power off. In Guided mode choose One clip (a10 and e10), Centre gap (a10 and f10) and Split rail (T+2 and T+22). Or set both probes with the meter menus. If you stepped, power off to return to continuity.',
    why: 'Five sockets share a spring clip. The centre trench separates clips; each supply rail also has a deliberate break after column 15.',
    change:
      'Fit a jumper from T+2 to T+22 with Bridge by name or Wire → By name. Compare the resistance before and after Undo. Did the metal inside the board change?',
  },
  {
    key: 'first',
    name: 'First light',
    meter: { pins: ['d12', 'd14'], branch: 'LED1', follow: true },
    scope: {
      probes: [
        ['5V', 'GND'],
        ['d12', 'd14'],
      ],
      across: { channel: 1, part: 'LED1' },
      feed: 'R1',
    },
    level: 'Beginner',
    question: 'Which way does current flow?',
    test: 'Run. Compare the supply with LED1 ΔV (anode minus cathode). Swap the meter probes and check the sign. Choose Branch current and compare LED1 with R1.',
    why: 'The model needs a forward voltage above 2 V. With 1 kΩ and a 10 Ω diode slope, I = (5 − 2) / 1010 A.',
    change:
      'Reverse LED1 and repeat. Then restore it and try a 2 kΩ resistor. Predict the ratio before measuring.',
  },
  {
    key: 'open',
    alternatives: ['reverse'],
    name: 'Find the fault',
    classroom: lampClass,
    figure: {
      image: 'lamp.webp',
      caption:
        'D8 rises 158 ticks after D2 falls in each replay. Across the three dark LEDs, the meter reads −5.000 V, Floating and 0.000 V. Only the last circuit still draws current through R1.',
    },
    meter: { pins: ['a14', 'GND'], branch: 'LED1' },
    level: 'Beginner',
    question: 'Why is the LED dark when D8 is high?',
    predict: 'Would zero current prove a wire is missing? What else could leave the LED dark?',
    test: 'Run and hold the switch. Compare a14 with ground, then probe across the LED. In Diagnostics, tap a lead to measure it.',
    why: 'A floating cathode has no defined voltage. A reversed LED has a negative anode-to-cathode voltage. Bypassing the LED on a single strip gives 0 V even though the resistor still carries current.',
    change:
      'In Diagnostics, choose Check repair. Locate the lead and use the meter hint if needed. Repair the path, repeat both presses, then undo and compare.',
  },
  {
    key: 'divider',
    name: 'Voltage divider',
    meter: { pins: ['A0', 'GND'] },
    figure: {
      image: 'divider.svg',
      caption:
        'A0 falls from 2.500 V to 1.667 V. The current through R1 rises from 250.00 µA to 333.33 µA, then splits between the two paths to ground.',
    },
    level: 'Intermediate',
    question: 'Is A0 half the supply?',
    predict: 'R1 = R2. What voltage do you expect at A0?',
    test: 'Read A0 to ground in Ω with power off. Choose a prediction in Lab guide to step. Tap the R1 current to measure it. Check A0 against 5 × R2 / (R1 + R2).',
    why: 'Without R3, equal resistors split 5 V equally. The ideal voltage probe draws no current. With R3, current can take two paths to ground, so A0 falls while R1 supplies more.',
    change:
      'Choose Add R3 to fit a 10 kΩ load in parallel with R2. Log the pair. Which value rose? Run for the next ADC sample and compare with Serial.',
  },
  {
    key: 'loaded',
    name: 'Load the divider',
    meter: { pins: ['A0', 'GND'] },
    figure: {
      image: 'divider-loads.svg',
      caption:
        'A 10 MΩ meter draws just 249.88 nA here. A0 drops by 1.249 mV, enough to move the ADC code from 512 to 511.',
    },
    level: 'Intermediate',
    question: 'Is A0 still half of 5 V?',
    predict: 'How will R3 change A0 and the R1 current?',
    test: 'Read the resistance from A0 to ground with power off. Choose a prediction to step. Compare the R1 current with R2 plus R3. Remove R3 in Lab guide and log the pair.',
    why: 'Two 10 kΩ paths to ground act like 5 kΩ. A0 falls to 5 / 3 V. The source current rises because the total resistance falls. Compare the currents before rounding.',
    change:
      'Add R3 again. Try 1 kΩ, 47 kΩ and 10 MΩ. Which load best represents a high-impedance meter? Run for a fresh ADC sample with each load.',
  },
  {
    key: 'pot',
    name: 'Analogue input',
    sweep: { id: 'RV1', kind: 'pot' },
    figure: {
      image: 'sweep-07.svg',
      caption:
        'Moving the wiper from 25% to 50% adds 256 counts. From 75% to 100% it adds just 255 because the top code is 1023.',
    },
    level: 'Intermediate',
    question: 'Can you predict the ADC code?',
    predict: 'At 50%, will the code be 511 or 512? What happens at 100%?',
    test: 'Run. Choose 0, 25, 50, 75 and 100% in Lab guide or drag the white centre of RV1. Log each sample. Compare A0 with Serial, then choose See bits.',
    why: 'The ADC takes the whole part of 1024 × Vin / 5 V, limited to 0–1023. The model keeps at least 1 Ω on each side of the wiper. At 100% the starter gives 4.999500 V, which rounds to 5.00 V on the scope.',
    change: 'Wire 10 kΩ from g14 to g20. Observe the change in the response at 50%.',
  },
  {
    key: 'bounce',
    name: 'Contact bounce',
    contacts: true,
    classroom: contactClass,
    level: 'Intermediate',
    question: 'Can one press become many?',
    predict: 'Count the changes you expect from pressing and releasing a mechanical pushbutton once.',
    test: 'In Debounce, check that D8 says ButtonLamp.hex. Replay 02 Bounce, select #7 and zoom to 10 ms. Count the D2 falls during one press. Tap Compare to run both sketches on those requests.',
    why: 'The contact reverses six times in 6.36 ms. ButtonLamp polls D2 and drives D8 immediately. The first two lanes show measurements. Ideal predicts what a stability filter would do with the measured D2 signal.',
    figure: {
      image: 'bounce.webp',
      caption:
        '02 Bounce: D2 falls four times during one press. Including release, D8 changes 14 times in lab 08 but only twice in lab 09.',
    },
    change:
      'Try 01 Clean, then 02 Bounce. Change Ideal hold from 0 to 0.5, 1 and 2 ms. Which lane changes? Log comparison at #7. How much delay did filtering add?',
    scope: { msPerDiv: 1, channel: 0 },
  },
  {
    key: 'debounce',
    name: 'Debounced button',
    contacts: true,
    classroom: contactClass,
    level: 'Intermediate',
    question: 'What does clean switching cost?',
    predict: 'Should a program that waits for 20 counts of millis() always reject a 19.5 ms press?',
    test: 'Replay 02 Bounce with Debounce.hex. Select #7, then Logic to time the last D2 fall to D8 rise. Return to Debounce → Compare. Try 03 Short tap, 04 Double and 05 Phase test.',
    why: 'Debounce compares integer millis() readings. Equal pulses can cross different numbers of clock updates. Ideal counts CPU ticks instead. Changing Ideal hold updates only the prediction.',
    figure: {
      image: 'debounce.webp',
      caption:
        '05 Phase test: the sketch records 28 → 48 and 89 → 108. Both presses last 19.5 ms, but only the first spans 20 counts. D8 rises after 19.237 ms.',
    },
    change:
      'In 05, compare low ticks and D8 at #1 and #3. Can a hold of 19.5 or 20 ms predict both decisions? Export CSV for both sketches. Close Compare and tap Check to test your loaded HEX on cases 01–04.',
    scope: { msPerDiv: 5 },
  },
  {
    key: 'blink',
    name: 'Time without delay',
    level: 'Intermediate',
    question: 'How long is one complete cycle?',
    test: 'Run for two seconds. Pause and tap T below the scope to mark two rising D8 edges. Compare the period with High.',
    why: 'The loop checks millis() without blocking. Each 400 ms interval changes the state, so one full cycle takes about 800 ms.',
    change:
      'Rewrite the interval and rebuild. How would you keep polling a second input in the same loop?',
    scope: {
      probes: [
        ['d12', 'd14'],
        ['D8', 'GND'],
      ],
      across: { channel: 0, part: 'LED1' },
      period: 'D8',
      msPerDiv: 200,
    },
  },
  {
    key: 'pwm',
    name: 'Pulse-width modulation',
    figure: {
      image: 'pwm.webp',
      caption:
        'At 50% on the dial, D9 stays high for 1.024 ms of a 2.040 ms period. That gives a duty cycle of 50.2%.',
    },
    level: 'Advanced',
    question: 'Can you dim an LED without lowering the supply?',
    test: 'Run at 50%. Pause and tap High below the scope. Clear the cursors with × and tap T for one period. Divide the two times, then turn RV1 and repeat.',
    why: 'Timer1 switches the output. Relative light follows integrated current, but the scope shows instantaneous voltage. Duty is high time divided by period.',
    change: 'Test 0%, 25%, 50% and 100%. Compare the endpoints with midrange operation.',
    scope: {
      probes: [
        ['A0', 'GND'],
        ['D9', 'GND'],
      ],
      period: 'D9',
      msPerDiv: 1,
      channel: 1,
    },
  },
  {
    key: 'rc',
    name: 'RC time constant',
    figure: {
      image: 'charging.svg',
      caption:
        'With R1 at 1 kΩ, 0.5, 1 and 2 µF reach 3.142361, 3.151444 and 3.156014 V at their respective time constants. Each first crosses 3.160603 V one 10 µs step later.',
    },
    level: 'Advanced',
    question: 'When will A0 reach 63.2%?',
    predict: 'If C1 doubles, what changes at one time constant: the time, the voltage or both?',
    test: 'Choose Step to τ and Mark A0. Try +10 µs to see the first sample above the target. Step to 5τ, then Log point. How much of the 5 V supply has C1 reached?',
    why: 'At τ = RC the continuous curve V(t) = 5(1 − exp(−t/RC)) reaches 3.160603 V. The 10 µs backward-Euler steps use the current at the end of each interval, so the simulated capacitor charges slightly more slowly.',
    change:
      'Set C1 to 2 µF. Step to τ again and compare the errors. Why does doubling the number of steps per time constant nearly halve the gap?',
    scope: { msPerDiv: 0.5, anchored: true },
  },
  {
    key: 'serial',
    name: 'Echo a packet',
    serial: true,
    level: 'Intermediate',
    question: 'How many bytes are in héllo?',
    predict:
      'Count the letters. Predict the number of bytes with no line ending, with LF and with CRLF.',
    test: 'Run, choose CRLF and send héllo. Pause and log the line. Check Hex, then open Timing and expand the instruments. Select CR and tap the raised data bits.',
    why: 'UTF-8 uses 0xc3 0xa9 for é. CR and LF add 0x0d 0x0a, so eight bytes return. The 8N1 model shows a start bit, eight data bits (least significant first), no parity and one stop bit.',
    change:
      'Send hello with LF and resume. Compare the 1040 µs frame with the time between writes in Timing. Export the CSV and try the Python notebook.',
  },
  {
    key: 'light',
    name: 'Light sensor',
    sweep: { id: 'LDR1', kind: 'ldr' },
    figure: {
      image: 'sweep-14.svg',
      caption:
        'From 1 to 10 lx, the code rises from 170 to 512. From 100 to 1000 lx it rises only from 853 to 984, even though both changes multiply the light by ten.',
    },
    level: 'Intermediate',
    question: 'What changes in bright light?',
    predict: 'If the light gets ten times brighter, will A0 rise by the same amount each time?',
    test: 'Run. Choose 1, 10, 100 and 1000 lx in Lab guide, or drag LDR1 up to brighten the light. Log each sample. Compare the changes in A0 and the ADC code.',
    why: 'This generic photoresistor follows R = 10 kΩ × (lux / 10)⁻⁰·⁷. More light reduces the upper resistance and raises the output.',
    change: 'Change the lower resistor. Where is the response most sensitive?',
  },
  {
    key: 'heat',
    name: 'Temperature sensor',
    sweep: { id: 'NTC1', kind: 'ntc' },
    figure: {
      image: 'sweep-15.svg',
      caption:
        'Warming from 0 to 25 °C adds 278 counts. The next 25 °C adds 241. A constant number of degrees per count would give a biased estimate.',
    },
    level: 'Advanced',
    question: 'How linear is the thermometer?',
    predict: 'Which gives a bigger change in A0: 0 to 25 °C, or 25 to 50 °C?',
    test: 'Run. Choose the temperature presets in Lab guide or drag the centre of NTC1. Log samples at 0, 25 and 50 °C. Try the cold and hot limits of the presets.',
    why: 'R = R₂₅ exp[3950(1/T − 1/298.15)], with kelvin temperatures. This teaching model excludes self-heating and thermal lag.',
    change:
      'Infer R from A0. Invert the exponential and compare your estimate with the applied temperature.',
  },
  {
    key: 'button',
    name: 'Board migration',
    board: 'c3',
    level: 'Advanced',
    figure: {
      image: 'boards.webp',
      caption:
        'With 1 kΩ and a 2 V LED knee, the simulated Uno draws 2.899 mA and the C3 draws 1.256 mA. At 470 Ω the C3 draws 2.574 mA. The drops across R1 and LED1 add to 3.236 V at IO4.',
    },
    question: 'What changes at 3.3 volts?',
    predict:
      'The Uno example draws 2.899 mA with a 1 kΩ resistor and a 2 V LED. Will the same parts draw more or less current at 3.3 V?',
    test: 'Run the ESP32-C3 teaching circuit. Hold SW1 or Space until IO5 falls and IO4 rises, then release. Open Lab guide → Log comparison. The Uno column uses an example unless you brought a measured press from Lab 01 → Compare boards. Choose Check my circuit. Predict how opening W2 changes IO4 and the current, then reveal the open-return result.',
    why: 'IO5 replaces D2 and IO4 replaces D8. With the same LED and resistor, less voltage remains to drive current at 3.3 V. The model includes 25 Ω at the output and a 10 Ω LED slope. It models event order, not native C3 timing.',
    change:
      'Select 470 Ω in the guide. Predict the new current with (3.3 − 2) / (470 + 25 + 10) A. Run and press again. How close is the result to the 1 kΩ Uno example? Why is IO4 below 3.3 V? Next, try Code → Examples. Which sketch lights the LED on release?',
  },
  {
    key: 'mixer',
    name: 'RGB colour mixer',
    level: 'Beginner',
    figure: {
      image: 'mixer.svg',
      caption:
        'With R, G and B all set to 1 the LED draws 6.763 mA. Disconnect W10: the same Serial line now accompanies three zero currents.',
    },
    question: 'Can you make purple with two switches?',
    predict: 'Red and blue each have a 1 kΩ resistor. Will they draw equal currents?',
    test: 'Run. Close DS1.1 for red and S1 for blue. Compare their shares of the total current. Log currents, then tap Blue to measure its branch. What does Serial show?',
    why: 'Closing DS1.1, DS1.2 or S1 pulls D2, D3 or D4 low. The sketch drives D8, D9 and D10. Red and blue light mix to make magenta. Blue needs more voltage than red, leaving less for its resistor. Percentages show current, not brightness. The total uses unrounded values.',
    change:
      'Close all three. Pause when Serial shows three ones. In Notebook → One-page result, capture A. Disconnect W10 in Schematic and capture B. What changed?',
  },
  {
    key: 'switches',
    name: 'Four levels, one pin',
    sweep: { id: 'DS1', kind: 'dip' },
    figure: {
      image: 'sweep-18.svg',
      caption:
        'Neither switch, DS1.1 alone, DS1.2 alone and both together give 0, 341, 511 and 614. The closest two levels are just 103 counts apart.',
    },
    level: 'Advanced',
    question: 'Can one ADC pin read two switches?',
    predict: 'Which switch alone will raise A0 more? Will the ADC distinguish all four settings?',
    test: 'Run. Try both open, DS1.1 only, DS1.2 only, then both closed. Log each sample. Compare A0 and the latest complete line in Serial.',
    why: 'R3 pulls A0 down. The switches add 20 kΩ and 10 kΩ paths to 5 V in parallel. For upper conductance G, V = 5G / (G + 1/R3). A 0.1 Ω contact puts the second switch just below half scale: code 511 even though the display rounds to 2.50 V.',
    change:
      'Set R1 to 10 kΩ. Which two switch positions now give the same code? Restore R1 and estimate the narrowest noise margin between adjacent levels.',
  },
  {
    key: 'driver',
    name: 'Measure a GPIO driver',
    figure: {
      image: 'driver.webp',
      caption:
        'Swapping the two CH1 leads changes 2.899 V to −2.899 V. R1 still carries 2.899 mA from D8. With the original leads, 470 Ω, 1 kΩ and 2 kΩ give 25.08, 24.84 and 25.10 Ω from the displayed digits, but 25.00 Ω from the full trace.',
    },
    level: 'Advanced',
    question: 'Why does a high output fall short of 5 V?',
    predict: 'Which lead on R1 will be at a higher voltage? Will swapping the leads change the current?',
    test: 'Close DS1.1 and step 1 ms. Tap CH1 to mark the leads across R1, then CH2 for 5V − D8. Try Swap CH1 leads. What changes sign?',
    why: 'Each channel reads red (+) minus black (−). With the original leads, the red LED current is CH1 / R1. The same current flows through the output driver, so its resistance is R1 × CH2 / CH1. Using 2.899 V and 0.072 V gives 24.84 Ω. The unrounded drops give 25 Ω.',
    change:
      'Reset leads, then Log driver. Set R1 to 2 kΩ. How does the smaller drop affect the estimate from the scope digits? Can you still find the same resistance at full precision?',
    scope: {
      probes: [
        ['b15', 'b21'],
        ['5V', 'D8'],
      ],
      across: { channel: 0, part: 'R1' },
      channel: 0,
      msPerDiv: 10,
    },
  },
  {
    key: 'bridge',
    name: 'Wheatstone bridge',
    figure: {
      image: 'meter.webp',
      caption:
        'R5 measures 500 Ω in the unpowered bridge. The voltage across it is zero at balance. Closing S1 produces a current of 454.51 µA.',
    },
    level: 'Advanced',
    question: 'How can two live points read 0 V between them?',
    predict:
      'With S1 open, which point will be higher: A0, A1 or neither? Will current flow through R5?',
    test: 'Check the resistance with power off. Choose a prediction to step. Tap A0 and A1 to measure each to ground, then A0 − A1 to measure between them. Close S1 and Log bridge.',
    why: 'With power off, two 2 kΩ paths shunt R5, giving 500 Ω. Powered, both dividers sit at 2.5 V. Their difference is zero, so R5 carries no current. Closing S1 adds a path through R6, lowering A1. R5 now conducts from A0 to A1 and loads both dividers.',
    change:
      'Keep S1 closed. Try 2 kΩ, then Lift R5. Why does the difference increase as the current falls? Compare with the Thévenin prediction under Explain balance. Undo to restore R5.',
    meter: { pins: ['d15', 'g15'], branch: 'R5' },
    scope: {
      probes: [
        ['A0', 'GND'],
        ['A1', 'GND'],
      ],
      branch: 'R5',
      msPerDiv: 50,
    },
  },
  {
    key: 'latency',
    name: 'Serial latency',
    figure: {
      image: 'latency.webp',
      caption:
        'The UART writes D (0x44) 10.592 ms after D8 rises in the busy run. With an empty queue the delay falls to 9 µs.',
    },
    serial: true,
    classroom: latencyClass,
    level: 'Advanced',
    question: 'Is the LED still on when the Uno writes the D in DOWN?',
    predict: 'How long do READY and UP take at 9600 baud, including both CRLF pairs?',
    test: 'In the guide, close S1 at 1 ms. Choose Inspect D, then Mark delay. Log the delay. Try 12 ms and zoom to the cursors. How much current flows through LED1 at the D in each run?',
    why: 'The sketch drives D8 before it prints. At 1 ms, ten startup bytes still need to be written. The LED goes dark before the D in DOWN reaches the transmit register. At 12 ms the register is free. The timestamp describes the write, not the switch.',
    change:
      'Try 11 ms. The first UP is already visible. Why can DOWN still have to wait? Compare the last startup write plus one frame with the D8 rise.',
    scope: {
      probes: [
        ['D2', 'GND'],
        ['D8', 'GND'],
      ],
      msPerDiv: 2,
      anchored: true,
      channel: 1,
    },
  },
  {
    key: 'sample',
    name: 'ADC sample and hold',
    figure: {
      image: 'acquisition.webp',
      caption:
        'At 203.75 µs the Uno holds two different voltages in two runs. Doubling the capacitance changes the ADC code from 187 to 98.',
    },
    level: 'Advanced',
    adc: true,
    question: 'Which voltage does the Uno remember?',
    predict:
      'A0 is charging. Will the first code match the voltage when the sketch asks, when it samples, or when the result is ready?',
    test: 'In Guided mode, step 1 ms. In ADC, log the first sample and tap Mark hold. Read A0 on the scope. Return to ADC and tap Hold → ready. How much did A0 rise?',
    why: 'The ADC holds the input partway through a conversion. The capacitor keeps charging while the Uno calculates the code. The first acquisition takes 13.5 ADC clocks; later ones take 1.5.',
    change:
      'Step four more times and read the complete line in Serial. Double C1 to 2 µF, reset and repeat. Expand ADC to see where the sample falls between code thresholds.',
    scope: { msPerDiv: 0.1, anchored: true, channel: 0 },
  },
  {
    key: 'filter',
    name: 'PWM low-pass filter',
    figure: {
      image: 'ripple.webp',
      caption:
        'The mean stays at 2.510 V. Opening S1 reduces the peak-to-peak ripple on A1 from 2.291 V to 0.254 V.',
    },
    level: 'Advanced',
    question: 'Can digital pulses make a steady voltage?',
    predict: 'D9 sends about 490 pulses per second. Will the blue trace follow every pulse?',
    test: 'At 50%, choose Run 25 ms & pause, then Log A1. Open S1 and choose Run 115 ms & pause. Compare the mean and peak-to-peak ripple (Vpp). Mark cycle shows the measured D9 period on the scope.',
    why: 'C1 charges through R1 and discharges between pulses. Opening S1 adds R2 in series, slowing both changes. At steady state the average stays close to 5 V × duty, but the ripple shrinks.',
    change:
      'Tap Fit beside A1 to magnify the ripple. Reset the scale and try 75%. Which filter settles sooner? At 100%, why can’t the scope mark a period?',
    scope: {
      probes: [
        ['D9', 'GND'],
        ['A1', 'GND'],
      ],
      channel: 0,
      period: 'D9',
      msPerDiv: 1,
    },
  },
  {
    key: 'shift',
    name: 'SPI shift register',
    figure: {
      image: 'spi.webp',
      caption:
        'On the SPI clock edges the Uno sends A6, 3D, 00 and reads 96, A6, 3D. The shift register sends its preload first.',
    },
    level: 'Advanced',
    spi: true,
    question: 'Why does the reply arrive one byte late?',
    predict: 'The Uno sends A6, 3D, 00 in hex. Which byte leaves the CB8 first if it starts with 96?',
    test: 'In Guided mode, step 1 ms. In SPI, compare MOSI (out) with MISO (back). Select byte 2 and tap a bit. Log it, then Show on logic to see the sampled edge. Return to SPI and try mode 1 on the same recording.',
    why: 'D10 selects the chip. On each sample edge the CB8 stores one incoming bit and the Uno reads one outgoing bit. After eight clocks the preload has left and the first sent byte is ready to come back.',
    change:
      'DS1.1 selects the second edge, DS1.2 makes the clock idle high. Close both, run, pause and choose Latest in mode 3. Close S1 and repeat with LSB first. Why does only 96 change?',
    scope: {
      probes: [
        ['D13', 'GND'],
        ['D10', 'GND'],
      ],
      logic: ['D11', 'D12', 'D2', 'D3', 'D4', 'e18'],
      channel: 0,
      msPerDiv: 0.1,
    },
  },
  {
    key: 'thermometer',
    name: 'I²C thermometer',
    figure: {
      image: 'i2c.webp',
      caption:
        'At tick 7,428 the fitted sensor holds SDA at 26.46 mV for ACK. Without the sensor the pull-up holds SDA at 5 V for NACK.',
    },
    level: 'Advanced',
    i2c: true,
    question: 'When is a NACK good news?',
    predict:
      'On clock nine the sender lets go of SDA. If nobody pulls it low, what voltage will you see?',
    test: 'In Guided mode, step 1 ms twice. In I²C, compare the first ACK with the last NACK. Tap Show on logic to see clock nine. Run for 40 ms or more and check Serial for 25 °C.',
    why: 'The Uno writes register 00 at address 0x48. A repeated START changes direction. The CB-T returns 80 hex while waiting for its first 10 ms conversion. The Uno ends a one-byte read with NACK. A NACK on the address instead means nobody answered.',
    change:
      'Close S1 to move the sensor to 0x49. Run and select Latest. Close DS1.1 so the Uno follows. Then close DS1.2 to read the ID instead. What changes on SDA?',
    scope: {
      probes: [
        ['SCL', 'GND'],
        ['SDA', 'GND'],
      ],
      logic: ['D2', 'D3', 'f16', 'e18', 'e19', '5V'],
      channel: 0,
      msPerDiv: 0.2,
    },
  },
  {
    key: 'hexDial',
    name: 'Seven-segment display',
    figure: {
      image: 'display.webp',
      caption:
        'The Uno sends 8 in both runs. Disconnecting W7 stops the current through segment g and the display reads 0.',
    },
    level: 'Beginner',
    serial: true,
    classroom: displayClass,
    question: 'Can an 8 turn into a 0 by accident?',
    predict: 'Which bar can go dark while the other six still form a number?',
    test: 'Press Run. Use the dial presets to compare 1, F and 8. Close S1 to add a point. Tap DIS1 to see the current through each bar.',
    why: 'Each bar is an LED. The Uno divides 1,024 input codes into 16 bins, from 0 to F. Mask 7F turns on a through g. Without the middle bar g, the remaining six spell 0. Serial reports the command; the display follows current.',
    change:
      'Choose 8, open S1, then Inspect W7 → Disconnect wire. Compare Serial with the display. In Multimeter choose Branch current for g. Undo to reconnect.',
    meter: { pins: ['d14', 'd16'], branch: 'DIS1G' },
    scope: {
      probes: [
        ['D3', 'GND'],
        ['D2', 'GND'],
      ],
      logic: ['A2', 'A1', 'A0', 'D4', 'D5', 'A3'],
      msPerDiv: 5,
    },
  },
  {
    key: 'turns',
    name: 'Rotary encoder',
    level: 'Intermediate',
    figure: {
      image: 'encoder.webp',
      caption:
        'One clockwise click produces 20 raw transitions. Four stable quadrature steps give CW 1 and 2.899 mA through the LED.',
    },
    quadrature: true,
    question: 'How can two switches tell which way you turned?',
    predict:
      'Both pins start high. If A falls before B on a clockwise turn, what will fall first on the way back?',
    test: 'Step 1 ms, then choose CW in the guide. Read A and B from left to right in Encoder. Check Serial for CW 1. Try CCW: does the LED return to its starting state?',
    why: 'A click passes through four pairs of levels. Clockwise gives 11 → 01 → 00 → 10 → 11. Counterclockwise visits them in reverse. The sketch waits for 1 ms of stability and counts four net steps. The LED lights on odd counts.',
    change:
      'Enable Bounce and turn once. Compare Raw with 1 ms stable. Inspect ENC1, swap D2 and D3, then turn the same way. Which changed: the contacts, the code or the order at the pins?',
    meter: { pins: ['e8', 'e10'], branch: 'ENC1' },
    scope: {
      probes: [
        ['D2', 'GND'],
        ['D3', 'GND'],
      ],
      logic: ['D8', 'e8', 'e10', 'e12', 'e24', 'e26'],
      msPerDiv: 5,
      channel: 0,
    },
  },
  {
    key: 'busy',
    name: 'Polling vs interrupts',
    figure: {
      image: 'interrupts.webp',
      caption:
        'The 18 ms loop misses all four changes. In replay 04 the loop reads 11 → 10 → 00 → 01 → 11. Sampling every third change makes three clockwise clicks look like one backwards.',
    },
    level: 'Advanced',
    interrupts: true,
    classroom: busyClass,
    question: 'Can the Uno miss a whole click?',
    predict:
      'The encoder changes every 4 ms. The main loop waits 18 ms between reads. Which will notice a click: the loop or the interrupt handler?',
    test: 'Step 1 ms, then tap CW once. Compare Poll and ISR in Interrupts. Pick an edge and open its ISR delay in Logic. Check Serial for P (polled) and I (interrupt) quarter-steps.',
    why: 'A whole click fits between two reads of the same level. D12 toggles at every poll. When the pair changes, the loop toggles D10 and the interrupt service routine (ISR) toggles D11. Only the ISR can run during delay(). Red and green show odd whole clicks counted by each method.',
    change:
      'Reset, close only DS1.1 to request 1 ms and repeat. Try the 12 ms replay. How can sampling a clockwise turn make it look as if the knob went backwards?',
    meter: { pins: ['f24', 'f26'], branch: 'LED2' },
    scope: {
      probes: [
        ['D2', 'GND'],
        ['D3', 'GND'],
      ],
      logic: ['D10', 'D11', 'D12', 'D8', 'D9', 'D4'],
      msPerDiv: 5,
      channel: 0,
    },
  },
  {
    key: 'greenhouse',
    name: 'Greenhouse dashboard',
    figure: {
      image: 'greenhouse.webp',
      caption:
        'Replay 06: the Uno misses a 7 ms outage. Both voltages rise again at 80.190 ms, after A4 held code 512 but before A5 held 1023. The samples are 112 µs apart. The display reads E, then C, then 3.',
    },
    level: 'Advanced',
    classroom: greenhouseClass,
    question: 'Can two sensors share one digit?',
    predict:
      'The light sensor and thermistor each feed a 10 kΩ resistor to ground. If a return opens, which way does its voltage move?',
    test: 'Run or replay 01. Light sets the digit from 0 to 9. In 02, compare 32 °C before and after warming to 35 °C. In 04 select an E, then C and the final number. Tap A4 or A5 for the held sample.',
    why: 'The Uno samples light on A4, then heat on A5 about every 20 ms. The point turns on around 35 °C and off around 30 °C. This memory is called hysteresis. A code near either rail gives E. The next good pair gives C for checking. A second good pair restores the number.',
    change:
      'In 06 select E and tap Scope. Which hold caught the outage? Open Timing. Compare Late and Middle with a 160 µs wait before A5. Which sketch misses each pulse? In 07 compare GPIO with DIS1 and repair the missing bar.',
    meter: { pins: ['d14', 'd16'], branch: 'DIS1G' },
    scope: {
      probes: [
        ['A4', 'GND'],
        ['A5', 'GND'],
      ],
      logic: ['D8', 'D5', 'A3', 'D3', 'D2', 'A2'],
      msPerDiv: 20,
      channel: 0,
    },
  },
  {
    key: 'pot',
    board: 'c3',
    name: 'C3 ADC saturation',
    level: 'Intermediate',
    adc: true,
    figure: {
      image: 'c3-adc.svg',
      caption:
        'The starter reaches 4095 at 76%. A 10 kΩ load from g14 to g20 lowers IO0 and moves the first top code to 86%. Both sweeps use the same 12-bit teaching model.',
    },
    sweep: { id: 'RV1', kind: 'pot' },
    meter: { pins: ['IO0', 'GND'] },
    scope: {
      probes: [
        ['IO0', 'GND'],
        ['3V3', 'GND'],
      ],
      msPerDiv: 10,
      channel: 0,
    },
    question: 'Can two voltages give the same top code?',
    predict:
      'RV1 spans 3.3 V. The ADC range ends at 2.5 V. At what dial setting will you first see 4095?',
    test: 'In Lab guide choose 50%, then Step 12 ms. Compare IO0 now with the raw code. Repeat at 75%, 76% and 100%. Log each sample. Use See bits, Mark sample and Serial to check the same reading.',
    why: 'GPIO0 is IO0 on this board. The teaching model uses the 0–2.5 V range for 11 dB attenuation. It takes the whole part of 4096 × Vin / 2.5 V, clipped to 0–4095. The voltage comes from the circuit solver. The raw 12-bit code is not a calibrated millivolt reading.',
    change:
      'In Code → Examples apply Raw and bit. Run from 0% to 50%, then from 100% to 50%. Why can the same ADC code accompany a different digital bit?',
  },
  {
    key: 'pwm',
    board: 'c3',
    name: 'C3 LEDC dimmer',
    level: 'Intermediate',
    figure: {
      image: 'c3-ledc.svg',
      caption:
        'Code 128 holds IO4 high for 500 µs each millisecond. LED1 draws 1.256 mA while high and averages 0.628 mA. Code 254 still pulses; 255 stays high.',
    },
    question: 'Does half duty mean half voltage?',
    predict: 'IO4 drives a red LED through 1 kΩ. What will a single reading show at 50% duty?',
    test: 'In Lab guide choose Step 8 ms. Compare IO4 now with the mean. Tap Next edge twice. Log PWM, then Mark cycle. Try codes 0, 254 and 255, stepping each time. Which have a measurable period?',
    why: 'LEDC switches IO4 between low and high while the sketch waits. At code 128 it is high for 128 of 256 counts. The LED draws current then, so the pin falls slightly below 3.3 V. Its mean is half the loaded high voltage. The largest code, 255, holds the pin high continuously.',
    change:
      'In Code → Examples apply Fast pulses. What changes when both the period and high time halve? Then try Two levels and compare two successive 8 ms steps.',
    scope: {
      probes: [
        ['3V3', 'GND'],
        ['IO4', 'GND'],
      ],
      period: 'IO4',
      branch: 'LED1',
      msPerDiv: 0.5,
      channel: 1,
    },
  },
  {
    key: 'print',
    board: 'c3',
    serial: true,
    name: 'C3 serial bytes',
    level: 'Beginner',
    figure: {
      image: 'c3-print.svg',
      caption:
        'Both lines contain c3 a9 f0 9f 92 a1 0d 0a. The first spans three print events at ticks 160, 3360 and 9760. The second arrives together at tick 12960.',
    },
    question: 'Can two identical lines have different timing?',
    predict:
      'The C3 prints é, then 💡, then a line ending. Next it prints all three together. How many bytes will each line use?',
    test: 'Choose Step 1 ms. In Lab guide compare Earlier and Latest. Tap a bulb byte to see it in Timing. Find CR and LF. Log both lines or capture them together in One-page result.',
    why: 'UTF-8 uses two bytes for é and four for 💡. CR and LF add two more. Each call emits its bytes at one teaching tick. Three calls spread the first line over 9600 ticks. The second line uses one call, so its first and last bytes share a tick. This is call timing, not a UART waveform.',
    change:
      'Try Code → Examples → Line endings. Which byte disappears? Then try Text vs byte. Why does writing 65 make an A?',
  },
  {
    key: 'shift',
    board: 'c3',
    name: 'C3 SPI bit order',
    level: 'Advanced',
    spi: true,
    figure: {
      image: 'c3-spi.svg',
      caption:
        'At 100 kHz the C3 samples IO5 every 160 ticks within a byte. Reading the first eight bits MSB first gives hex 96. Reversing only the decoder gives 69 from the same samples.',
    },
    question: 'Can the same eight bits mean 96 or 69?',
    predict:
      'The shift register sends 1 0 0 1 0 1 1 0. Which bit has weight 128 if the most significant bit (MSB) comes first? What if the least significant bit (LSB) comes first?',
    test: 'Open both DS1 switches. Step 1 ms. In the SPI guide, choose each order and compare MISO with Serial hex. Try Other edge. Return to the sketch order, tap a bit and choose Show on logic. Capture both orders in One-page result.',
    why: 'IO7 selects U1. IO4 clocks a bit out on IO6 (MOSI) and back on IO5 (MISO). Changing the decoder reverses the weights, not the wire. In mode 0 the C3 samples on rising edges. Falling edges can coincide with data changes, so the decoder marks uncertain bytes ??.',
    change:
      'Apply Code → Examples → LSB first. Which replies change? Try Mode 3 with both switches closed. Then disconnect W4, step and compare IO5 with e18. Did the chip stop shifting?',
    scope: {
      probes: [
        ['IO4', 'GND'],
        ['IO7', 'GND'],
      ],
      logic: ['IO6', 'IO5', 'e18', 'f16', 'f17'],
      channel: 0,
      msPerDiv: 0.1,
    },
  },
]
