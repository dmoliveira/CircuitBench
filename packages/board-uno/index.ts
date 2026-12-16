import {
  CPU,
  AVRIOPort,
  AVRTimer,
  AVRUSART,
  usart0Config,
  portBConfig,
  portCConfig,
  portDConfig,
  timer0Config,
  timer1Config,
  timer2Config,
  avrInstruction,
} from 'avr8js'
import { parseHex } from './hex'
import { UnoADC } from './adc'
import { rxLimit } from './serial'
import type { Reading, Driver } from '../electrical'
export { rxLimit }

const modes: Driver[] = [0, 1, 'Z', 'pull']
export class Uno {
  cpu: CPU
  adc: UnoADC
  uart: AVRUSART
  dirty = true
  pins: { name: string; bit: number; port: AVRIOPort }[] = []
  rx: number[] = []
  samples: Record<string, number> = {}
  constructor(hex: string, serial: (cycle: number, b: number) => void) {
    const cpu = (this.cpu = new CPU(parseHex(hex).words, 2048))
    for (const timer of [timer0Config, timer1Config, timer2Config]) new AVRTimer(cpu, timer)
    for (const cfg of [portDConfig, portBConfig, portCConfig]) {
      const port = new AVRIOPort(cpu, cfg)
      port.addListener(() => {
        this.dirty = true
      })
      for (let i = 0; i < (cfg === portDConfig ? 8 : 6); i++) {
        this.pins.push({
          name: cfg === portCConfig ? 'A' + i : 'D' + (cfg === portBConfig ? 8 + i : i),
          bit: i,
          port,
        })
      }
    }
    this.adc = new UnoADC(cpu)
    this.uart = new AVRUSART(cpu, usart0Config, 16000000)
    preserveUsartFlags(cpu)
    this.uart.onByteTransmit = (b) => {
      if (this.uart.txEnable) serial(cpu.cycles, b)
    }
    this.uart.onRxComplete = () => this.feed()
    this.uart.onConfigurationChange = () => this.feed()
  }
  get cycles() {
    return this.cpu.cycles
  }
  get pc() {
    return this.cpu.pc * 2
  }
  get baud() {
    return this.uart.txEnable || this.uart.rxEnable ? this.uart.baudRate : 0
  }
  get serialPort() {
    const u = this.uart
    const parity = !u.parityEnabled ? 'N' : u.parityOdd ? 'O' : 'E'
    // Use UBRR0 and U2X0 directly. baudRate is rounded down, so inverting
    // it would give a fractional clock count for a whole asynchronous bit.
    const { UBRRH, UBRRL, UCSRA, UCSRC, UCSRB } = usart0Config
    const registers = this.cpu.data
    const divisor = (registers[UBRRH] << 8) | registers[UBRRL]
    const bitCycles = (divisor + 1) * (registers[UCSRA] & 2 ? 8 : 16)
    // Reconstruct only asynchronous 5–8 bit frames. The byte callback
    // cannot carry a ninth data bit. Parity mode 01 is reserved.
    const supported =
      !(registers[UCSRC] & 0xc0) &&
      !(registers[UCSRB] & 4) &&
      (registers[UCSRC] & 0x30) !== 0x10 &&
      divisor <= 4095
    return {
      rx: u.rxEnable,
      tx: u.txEnable,
      pending: this.rx.length + Number(u.rxBusy),
      format: supported ? `${u.bitsPerChar}${parity}${u.stopBits}` : 'unsupported',
      frameCycles: supported
        ? bitCycles * (1 + u.bitsPerChar + Number(u.parityEnabled) + u.stopBits)
        : 0,
    }
  }
  send(s: string) {
    if (!this.uart.rxEnable) return 'RX is off. Run until the sketch enables serial input.'
    const bytes = new TextEncoder().encode(s)
    if (!bytes.length) return 'Enter text or choose a line ending.'
    if (bytes.length + this.serialPort.pending > rxLimit)
      return 'RX queue full. Let the sketch run, then send again.'
    this.rx.push(...bytes)
    this.feed()
  }
  feed() {
    if (this.rx.length && this.uart.rxEnable && !this.uart.rxBusy) this.uart.writeByte(this.rx.shift()!)
  }
  drivers() {
    this.dirty = false
    const d: Record<string, Driver> = {}
    for (const { name, port, bit } of this.pins) d[name] = modes[port.pinState(bit)]
    return d
  }
  sample(r: Reading) {
    for (const { name, bit, port } of this.pins) {
      const level = r.logic[name]
      if (typeof level === 'number') this.samples[name] = level
      port.setPin(bit, this.samples[name] === 1)
      if (name[0] === 'A') this.adc.channelValues[bit] = r.volts[name]
    }
  }
  advance(until: number) {
    const cpu = this.cpu
    while (cpu.cycles < until && cpu.cycles < this.adc.boundary && !this.dirty) {
      avrInstruction(cpu)
      cpu.tick()
    }
  }
}

// AVR8js 0.21.1 drops read-only flags on UCSR0A writes and clears RXC on
// UCSR0B writes that *keep* RX enabled. HardwareSerial does both inside
// its TX interrupt, sometimes while an RX interrupt is waiting. Preserve
// the peripheral's other hooks and timing. DS40002061B §§20.7.6, 20.11.2–3.
function preserveUsartFlags(cpu: CPU) {
  const { UCSRA, UCSRB, UDR, rxCompleteInterrupt } = usart0Config
  const RXC = 0x80,
    TXC = 0x40,
    RXEN = 0x10
  const receive = {
    address: rxCompleteInterrupt,
    flagRegister: UCSRA,
    flagMask: RXC,
    enableRegister: UCSRB,
    enableMask: 0x80,
    constant: true,
  }
  const writeA = cpu.writeHooks[UCSRA]
  cpu.writeHooks[UCSRA] = (value, old, addr, mask) => {
    const handled = writeA(value, old, addr, mask)
    // Bits 1:0 are writable. Of the status flags only TXC is write-one-to-clear.
    cpu.data[UCSRA] |= old & 0xfc & ~(value & TXC)
    return handled
  }
  const writeB = cpu.writeHooks[UCSRB]
  cpu.writeHooks[UCSRB] = (value, old, addr, mask) => {
    const unread = cpu.data[UCSRA] & RXC
    const handled = writeB(value, old, addr, mask)
    if (unread) {
      if (value & RXEN) cpu.setInterruptFlag(receive)
      else cpu.readData(UDR) // Disabling the receiver flushes its buffer.
    }
    return handled
  }
}
