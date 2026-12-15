import type { Kind } from '../../packages/topology'

// Match the same vocabulary in the parts drawer and the lesson index.
export const partTerms: Partial<Record<Kind | 'wire', string>> = {
  ldr: 'lux light sensor',
  ntc: 'temperature sensor',
  led: 'lamp red',
  pot: 'dial knob wiper variable resistor',
  encoder: 'CB-Q24 quadrature click turn knob mechanical switch detent gray code',
  cb8: 'digital chip IC DIP8 MOSI MISO',
  cbt: 'CB-T digital chip IC DIP8 i2c temperature sensor SCL SDA',
  digit: 'seven segment LED display digit common anode cathode CC CA hexadecimal decimal point',
}
