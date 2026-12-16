import type { Kind } from '../../packages/topology'

// Match the same vocabulary in the parts drawer and the lesson index.
export const partTerms: Partial<Record<Kind | 'wire', string>> = {
  resistor: 'resistance ohm ohms colour bands color bands',
  capacitor: 'capacitance farad microfarad uf',
  wire: 'jumper cable lead connection',
  button: 'momentary switch push button',
  ldr: 'lux light sensor photocell',
  ntc: 'temperature sensor',
  led: 'lamp red',
  pot: 'dial knob wiper variable resistor',
  encoder: 'CB-Q24 quadrature click turn knob mechanical switch detent gray code',
  cb8: 'digital chip IC DIP8 MOSI MISO',
  cbt: 'CB-T digital chip IC DIP8 i2c temperature sensor SCL SDA',
  digit: 'seven segment LED display digit common anode cathode CC CA hexadecimal decimal point',
}
