import type { Driver, Reading } from '../electrical'
export const lessonSource = `// ESP32-C3 teaching model · 3.3 V
void setup() {
  pinMode(5, INPUT_PULLUP);
  pinMode(4, OUTPUT);
  Serial.println("READY");
}

void loop() {
  digitalWrite(4, !digitalRead(5));
  delay(1);
}`

// Deliberately small, non-evaluating instruction grammar. No arbitrary JS/C++.
export class TeachingC3 {
  cycles = 0
  pc = 0
  baud = 0
  dirty = true
  wake = 0
  samples: Record<string, number> = {}
  pads: Record<string, Driver> = {}
  ops: (() => void)[] = []
  loop = 0
  constructor(source: string, serial: (cycle: number, byte: number) => void) {
    if (source.length > 4096) throw Error('Teaching sketch exceeds 4 KiB')
    const m = source
      .replace(/\/\/[^\n]*/g, '')
      .match(/^\s*void\s+setup\s*\(\s*\)\s*\{([^{}]*)\}\s*void\s+loop\s*\(\s*\)\s*\{([^{}]*)\}\s*$/)
    if (!m) throw Error('Teaching mode needs void setup() and void loop() with simple statements.')
    const pin = (n: string) => {
      if (!/^(0|1|2|3|4|5|6|7|8|9|10|18|19)$/.test(n)) throw Error(`No teaching GPIO ${n}`)
      return 'IO' + n
    }
    for (const n of [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 18, 19]) this.pads['IO' + n] = 'Z'
    for (const block of m.slice(1)) {
      this.loop = this.ops.length
      if (block.trim() && !block.trim().endsWith(';')) throw Error('Missing semicolon')
      for (const raw of block.split(';')) {
        const line = raw.replace(/\s+/g, '')
        if (!line) continue
        const mode = line.match(/^pinMode\((\d+),(INPUT_PULLUP|OUTPUT|INPUT)\)$/)
        const write = line.match(/^digitalWrite\((\d+),(HIGH|LOW|[01]|(!?)digitalRead\((\d+)\))\)$/)
        const delay = line.match(/^delay\((\d{1,6})\)$/)
        const print = raw
          .trim()
          .match(/^Serial\.println\(\s*("[^"]*"|millis\(\)|digitalRead\((\d+)\))\s*\)$/)
        if (mode) {
          const p = pin(mode[1])
          this.ops.push(() => {
            this.pads[p] = mode[2] === 'OUTPUT' ? 0 : mode[2] === 'INPUT' ? 'Z' : 'pull'
            this.dirty = true
          })
        } else if (write) {
          const p = pin(write[1]),
            input = write[4] ? pin(write[4]) : null
          this.ops.push(() => {
            if (typeof this.pads[p] !== 'number') throw Error(`Set ${p} to OUTPUT first`)
            const next = input
              ? Boolean(this.samples[input]) !== Boolean(write[3])
              : ['HIGH', '1'].includes(write[2])
            this.dirty = this.pads[p] !== Number(next)
            this.pads[p] = next ? 1 : 0
          })
        } else if (delay)
          this.ops.push(() => {
            this.wake = this.cycles + Number(delay[1]) * 16000
          })
        else if (print) {
          const p = print[2] ? pin(print[2]) : null
          this.ops.push(() => {
            const s = p
              ? String(this.samples[p] ?? 0)
              : print[1] === 'millis()'
                ? String(Math.floor(this.cycles / 16000))
                : print[1].slice(1, -1)
            for (const b of new TextEncoder().encode(s + '\r\n')) serial(this.cycles, b)
            this.wake = this.cycles + 1600 * (s.length + 2)
          })
        } else throw Error(`Outside C3 teaching subset: ${raw.trim().slice(0, 64)}`)
      }
    }
    if (this.loop === this.ops.length) throw Error('Add a statement to loop()')
  }
  send() {
    throw Error('C3 teaching serial is output only')
  }
  sample(r: Reading) {
    for (const p in this.pads) if (typeof r.logic[p] === 'number') this.samples[p] = r.logic[p] as number
  }
  drivers() {
    this.dirty = false
    return { ...this.pads }
  }
  advance(until: number) {
    while (this.cycles < until && !this.dirty) {
      if (this.wake > this.cycles) {
        this.cycles = Math.min(until, this.wake)
        continue
      }
      this.ops[this.pc++]()
      if (this.pc === this.ops.length) this.pc = this.loop
      this.wake = Math.max(this.wake, this.cycles + 160)
    }
  }
}
