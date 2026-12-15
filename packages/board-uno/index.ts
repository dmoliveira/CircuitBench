import {
  CPU,
  AVRIOPort,
  AVRTimer,
  AVRADC,
  AVRUSART,
  adcConfig,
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
import type { Reading, Driver } from '../electrical'

const modes: Driver[] = [0, 1, 'Z', 'pull']
export class Uno {
  cpu: CPU
  adc: AVRADC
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
    this.adc = new AVRADC(cpu, adcConfig)
    this.uart = new AVRUSART(cpu, usart0Config, 16000000)
    this.uart.onByteTransmit = (b) => serial(cpu.cycles, b)
    this.uart.onRxComplete = () => this.feed()
  }
  get cycles() {
    return this.cpu.cycles
  }
  get pc() {
    return this.cpu.pc * 2
  }
  get baud() {
    return this.uart.txEnable ? this.uart.baudRate : 0
  }
  send(s: string) {
    this.rx.push(...new TextEncoder().encode(s.slice(0, 256)))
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
      if (name[0] === 'A' && r.volts[name] != null) this.adc.channelValues[bit] = r.volts[name]
    }
  }
  advance(until: number) {
    const cpu = this.cpu
    while (cpu.cycles < until && !this.dirty) {
      avrInstruction(cpu)
      cpu.tick()
    }
  }
}
