import { createHash } from 'node:crypto'
import { expect, test } from 'vitest'
import { dialSource } from '../packages/board-c3'
import { Lab } from '../packages/runtime'
import { FrameSender, restoreFrame } from '../packages/runtime/transport'
import type { WorkerFrame } from '../packages/runtime/worker'
import { example } from '../packages/topology/examples'

const digest = (frame: WorkerFrame) => createHash('sha256').update(JSON.stringify(frame)).digest('hex')

test('the scope, ADC and UTF-8 histories survive independent eviction and complete window loss', () => {
  const lab = new Lab(
    example('pot', 'c3'),
    `void setup() { ledcAttach(4, 2000, 10); ledcWrite(4, 513); }
     void loop() { Serial.println("Ω💡"); Serial.println(analogRead(0)); }`,
  )
  const sender = new FrameSender()
  let previous: WorkerFrame | undefined
  function receive(ms: number) {
    lab.advance(ms * 16000)
    const full = { ...lab.frame(true), runId: 1, changeId: 0 }
    const packet = structuredClone(sender.packet(full))
    const frame = restoreFrame(packet, previous)!
    // Compare the complete result with the original, bounded full-frame view.
    const expected = {
      ...full,
      trace: full.trace.slice(-2048),
      gap: full.gap || full.trace.length > 2048,
    }
    expect(digest(frame), `full frame at ${ms} ms`).toBe(digest(expected))
    previous = frame
    return { frame, sent: packet.frame }
  }
  const first = receive(300).frame
  const frozen = digest(first)
  const clipped = receive(540).frame
  expect(clipped.trace).toHaveLength(2048)
  expect(clipped.gap).toBe(true)
  expect(clipped.serialDropped).toBeGreaterThan(0)
  expect(clipped.adcDropped).toBe(0)
  const partial = receive(580)
  expect(partial.frame.adcDropped).toBeGreaterThan(0)
  expect(partial.sent.trace).toHaveLength(160)
  expect(partial.sent.serial.length).toBeLessThan(partial.frame.serial.length)
  const idle = receive(580)
  expect(idle.sent.trace).toHaveLength(0)
  expect(idle.frame.trace).toBe(partial.frame.trace)
  expect(idle.frame.serial).toBe(partial.frame.serial)
  receive(1280) // The visible window has advanced past the previous marker.
  receive(2100) // The underlying simulation ring has also wrapped.
  receive(2260)
  receive(4700) // No overlap even in the simulation ring.
  expect(digest(first)).toBe(frozen)
})

test('same-tick input order survives batched delivery and a discarded frame before rewiring', () => {
  const circuit = example('pot', 'c3')
  const lab = new Lab(circuit, dialSource)
  const sender = new FrameSender()
  const send = (runId: number, changeId: number) =>
    structuredClone(sender.packet({ ...lab.frame(true), runId, changeId }))
  lab.advance(16000)
  const first = restoreFrame(send(1, 0))!
  const queued = [25, 75, 25].map((value, i) => {
    lab.set('RV1', value)
    return send(1, i + 1)
  })
  expect(restoreFrame(queued[0])).toBeUndefined()
  const second = restoreFrame(queued[0], first)!
  const last = restoreFrame(queued[1], second)!
  expect(first.log).toHaveLength(0)
  expect(last.log.map((e) => e.value)).toEqual([25, 75])
  expect(last.trace.slice(-2).map((s) => s.cycle)).toEqual([16000, 16000])
  expect(last.changeId).toBe(2)

  // The third packet is still in transit when the UI invalidates run 1.
  lab.edit({ ...circuit, wires: circuit.wires.slice(0, 2) })
  const edited = restoreFrame(send(2, 4))!
  expect(edited.log.map((e) => e.value)).toEqual([25, 75, 25])
  expect(edited.trace.at(-1)).toMatchObject({ rewired: true, cycle: 16000 })
  expect(edited.trace).toEqual(lab.trace)
  expect(restoreFrame(queued[2], edited)).toBeUndefined()
  lab.advance(200000)
  const resumed = restoreFrame(send(2, 4), edited)!
  expect(resumed.adc.at(-1)?.voltage).toBeNull()
  expect(resumed.serial).toEqual(lab.serial)
  expect(edited.serial).toEqual(first.serial)
})
