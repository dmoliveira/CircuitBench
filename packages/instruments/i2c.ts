import type { Sample } from '../runtime'

export type I2cConfig = { scl: string; sda: string }
export const unoI2c: I2cConfig = { scl: 'SCL', sda: 'SDA' }
type Bit = { cycle: number; data: 0 | 1; volts: number | null }
export type I2cWord = {
  // Only address bytes carry the tick of their preceding START or repeated START.
  start?: number
  address: number
  read: boolean
  raw: number
  ack: boolean
  samples: Bit[]
}
export type I2cTransfer = { start: number; end: number; words: I2cWord[]; fault?: string }
export type I2cCapture = { transfers: I2cTransfer[]; notice?: string }

// Passive, seven-bit I²C. A rising SCL is *tentatively* a sample: SDA can
// still change before the next fall, making this the setup for Sr or P.
// Only commit a bit when the high phase ends without such a condition.
export function decodeI2c(trace: Sample[], { scl, sda }: I2cConfig): I2cCapture {
  const transfers: I2cTransfer[] = []
  if (scl === sda) return { transfers, notice: 'Choose different pins for SCL and SDA.' }
  let prior: Sample | undefined
  let start: number | undefined, segment: number | undefined
  let words: I2cWord[] = [],
    samples: Bit[] = []
  let pending: Bit | undefined
  let fault: string | undefined, notice: string | undefined
  let address = 0,
    read = false
  // A clipped prefix may contain an otherwise convincing repeated START.
  // Require an observed STOP to synchronise before accepting the next START.
  let synced = trace[0]?.cycle === 0
  for (let i = 0; i < trace.length; i++) {
    const row = trace[i]
    if (trace[i + 1]?.cycle === row.cycle) continue
    const before = prior?.bits
    prior = row
    const clock = row.bits[scl],
      data = row.bits[sda]
    if (typeof clock !== 'number' || typeof data !== 'number') {
      notice = `${typeof clock !== 'number' ? 'SCL' : 'SDA'} is floating or indeterminate. Check the pull-up.`
      if (start != null) fault ??= notice
      pending = undefined
      continue
    }
    if (typeof before?.[scl] !== 'number' || typeof before[sda] !== 'number') {
      if (clock && data) notice = undefined
      continue
    }
    if (before[scl] === 1 && clock === 1 && data !== before[sda]) {
      if (start != null) {
        if (segment != null || samples.length || !pending)
          fault ??= `Incomplete byte · ${samples.length} of 9 clocks.`
        if (data === 1) {
          transfers.push({ start, end: row.cycle, words: fault ? [] : words, fault })
          start = undefined
          notice = undefined
        }
      }
      pending = undefined
      if (data === 1) {
        synced = true
        continue
      }
      if (!synced) continue
      if (start == null) {
        start = row.cycle
        words = []
        fault = notice = undefined
      }
      segment = row.cycle
      samples = []
      continue
    }
    if (start == null || fault || before[scl] === clock) continue
    if (clock === 1) {
      if (before[sda] !== data) fault = 'SDA changed as SCL rose. Sample time is ambiguous.'
      pending = { cycle: row.cycle, data, volts: row.values[sda] ?? null }
      continue
    }
    if (!pending) continue // first fall after S or Sr
    samples.push(pending)
    pending = undefined
    if (samples.length < 9) continue
    const raw = samples.slice(0, 8).reduce((v, b) => (v << 1) | b.data, 0)
    if (segment != null) {
      if ((raw & 0xf8) === 0xf0) fault = '10-bit address prefix. Choose a 7-bit device.'
      address = raw >> 1
      read = !!(raw & 1)
    }
    words.push({ start: segment, address, read, raw, ack: samples[8].data === 0, samples })
    samples = []
    segment = undefined
  }
  if (start != null && (fault || !transfers.length))
    notice = fault ?? `Waiting for STOP · ${words.length} complete bytes so far.`
  if (!transfers.length)
    notice ??=
      synced || !trace.length
        ? 'Waiting for START and STOP.'
        : 'History starts mid-capture. Waiting for STOP.'
  return { transfers, notice }
}

export const busHex = (n: number) => n.toString(16).toUpperCase().padStart(2, '0')
export const i2cAck = (w: I2cWord) => (w.ack ? 'ACK' : 'NACK')
export const i2cLabel = (w: I2cWord) =>
  w.start != null ? `0x${busHex(w.address)} ${w.read ? 'R' : 'W'}` : busHex(w.raw)
export function i2cMeaning(w: I2cWord) {
  if (w.start != null)
    return w.ack
      ? `Target accepted address 0x${busHex(w.address)} for ${w.read ? 'read' : 'write'}.`
      : `No reply at 0x${busHex(w.address)}. Check the address and power.`
  if (w.read)
    return w.ack
      ? 'Controller requests another byte.'
      : 'Controller ends the read. This NACK is expected.'
  return w.ack ? 'Target accepted the data byte.' : 'Target did not acknowledge this data byte.'
}

// Optional teaching interpretation. Never read the part, its current dial or
// the firmware console: even an old capture must explain its own reply.
export function cbtReply(t: I2cTransfer) {
  if (t.fault || t.words.length !== 4) return
  const [write, pointer, read, data] = t.words
  if (
    write.start !== t.start ||
    write.read ||
    !write.ack ||
    pointer.start != null ||
    !pointer.ack ||
    read.start == null ||
    !read.read ||
    !read.ack ||
    read.address !== write.address ||
    data.start != null ||
    data.ack
  )
    return
  if (pointer.raw === 1) return `ID ${busHex(data.raw)}`
  if (pointer.raw !== 0) return
  if (data.raw === 0x80) return 'WAIT'
  const temp = data.raw < 128 ? data.raw : data.raw - 256
  return temp < -30 || temp > 110 ? 'Out of range' : `${temp} °C`
}
export function i2cNote(c: I2cConfig, t: I2cTransfer, index: number, bit: number) {
  const w = t.words[index],
    sample = w.samples[bit]
  const words = t.words.map(
    (word, i) => `${word.start != null ? (i ? 'Sr ' : 'S ') : ''}${i2cLabel(word)} ${i2cAck(word)}`,
  )
  return `[${t.start / 16000} ms] I²C · SCL/SDA: ${c.scl}/${c.sda} · 7-bit · hex\n${words.join(' · ')} · P\nByte ${index + 1} (wire ${busHex(w.raw)}), ${bit === 8 ? 'clock 9' : `bit ${7 - bit}`} · SDA ${sample.data} at tick ${sample.cycle}${sample.volts == null ? '' : ` · ${sample.volts.toFixed(4)} V`}\n${i2cMeaning(w)}`
}
export function i2cCsv(c: I2cConfig, capture: I2cCapture) {
  const rows = [
    'start_tick,stop_tick,scl,sda,byte,condition,condition_tick,address_hex,direction,wire_hex,ack,clock,sample_tick,sda_bit,sda_volts,status',
  ]
  for (const t of capture.transfers) {
    const prefix = [t.start, t.end, c.scl, c.sda]
    if (t.fault) rows.push([...prefix, ...Array(11).fill(''), t.fault].join(','))
    for (const [j, w] of t.words.entries())
      for (const [i, s] of w.samples.entries())
        rows.push(
          [
            ...prefix,
            j + 1,
            w.start == null ? '' : j ? 'Sr' : 'S',
            w.start ?? '',
            busHex(w.address),
            w.read ? 'R' : 'W',
            busHex(w.raw),
            i2cAck(w),
            i + 1,
            s.cycle,
            s.data,
            s.volts,
            'ok',
          ].join(','),
        )
  }
  return [...rows, ''].join('\r\n')
}
