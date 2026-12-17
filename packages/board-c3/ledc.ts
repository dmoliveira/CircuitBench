import { ticksPerSecond } from '../runtime/clock'

export const c3Ledc = {
  model: 'LEDC-1',
  pin: 'IO4',
  frequencies: [500, 1000, 2000],
  minBits: 4,
  maxBits: 10,
}

// One edge-aligned teaching timer. All supported periods are whole ticks.
// A write changes the next period, never the pulse already in progress.
export class TeachingLEDC {
  boundary = Infinity
  private period: number
  private high = 0
  private duty = 0
  private activeSinceTick?: number
  private pending?: { duty: number; cycle: number }

  constructor(
    private start: number,
    private hz: number,
    private bits: number,
  ) {
    this.period = ticksPerSecond / hz
  }

  private rollover(tick: number) {
    return tick + this.period - ((tick - this.start) % this.period)
  }

  write(tick: number, duty: number) {
    const cycle = this.rollover(tick)
    this.pending = { duty, cycle }
    this.boundary = Math.min(this.boundary, cycle)
  }

  edge(tick: number) {
    if ((tick - this.start) % this.period !== 0) {
      this.boundary = this.rollover(tick)
      return 0
    }
    if (this.pending) {
      if (this.activeSinceTick === undefined || this.duty !== this.pending.duty)
        this.activeSinceTick = tick
      this.duty = this.pending.duty
      this.pending = undefined
      const levels = 2 ** this.bits
      // Arduino-ESP32 3.3.7 ledcWrite promotes the largest code to full on.
      this.high = this.duty === levels - 1 ? this.period : Math.round((this.period * this.duty) / levels)
    }
    this.boundary = this.high && this.high < this.period ? tick + this.high : Infinity
    return this.high ? 1 : 0
  }

  status() {
    return {
      model: c3Ledc.model,
      pin: c3Ledc.pin,
      frequencyHz: this.hz,
      resolutionBits: this.bits,
      startTick: this.start,
      periodTicks: this.period,
      duty: this.duty,
      activeSinceTick: this.activeSinceTick,
      highTicks: this.high,
      pending: this.pending,
    }
  }
}

export type LedcStatus = ReturnType<TeachingLEDC['status']>
