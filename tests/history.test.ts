import { test, expect } from 'vitest'
import { begin, commit, replayStart, travel, withSettings, maxEdits } from '../packages/topology/history'
import { example } from '../packages/topology/examples'

test('physical switch settings survive a rewire and a board move but stop at an explicit setup revision', () => {
  const base = example('mixer')
  const preset = { ...base, parts: base.parts.map((p) => (p.id === 'DS1' ? { ...p, setting: 1 } : p)) }
  const unplugged = { ...preset, wires: preset.wires.slice(0, -1) }
  const moved = { ...unplugged, layout: { breadboard: [1, 2] as [number, number] } }
  const state = travel(commit(commit(commit(begin(base), preset), unplugged), moved), true)
  const saved = withSettings(structuredClone(state), { DS1: 3 })
  const forward = travel(saved, false)
  expect(forward.current.parts).toBe(saved.current.parts)
  expect(forward.current.parts[0].setting).toBe(3)
  const undo = travel(saved, true)
  expect(undo.current.wires.length).toBe(base.wires.length)
  expect(undo.current.parts[0].setting).toBe(3)
  expect(travel(undo, true).current.parts[0].setting).toBeUndefined()
  expect(preset.parts[0].setting).toBe(1)
})

test('restoring a replay with a default switch retains layout-only history across a local save', () => {
  const original = example('bridge')
  const moved = commit(begin(original), { ...original, layout: { breadboard: [4, 1] } })
  const after = withSettings(moved, { S1: 1 })
  const stored = structuredClone(replayStart(after, original))
  expect(stored.current.parts.at(-1)?.setting).toBeUndefined()
  expect(stored.current.layout?.breadboard).toEqual([4, 1])
  const restored = withSettings(stored, { S1: 1 })
  const undo = travel(restored, true)
  expect(undo.current.parts).toBe(restored.current.parts)
  expect(undo.current.parts.at(-1)?.setting).toBe(1)
  expect(undo.current.layout).toBeUndefined()
})

test('only the last 500 committed moves survive, round-trip in order and branch after an edit', () => {
  const c = example('button')
  let state = begin(c)
  for (let i = 1; i <= 520; i++) state = commit(state, { ...c, layout: { breadboard: [i / 10, 0] } })
  expect(state.undo).toHaveLength(500)
  // A local save halfway through a session keeps both stacks and structural sharing.
  for (let i = 519; i >= 20; i--) {
    if (i === 271) state = structuredClone(state)
    state = travel(state, true)
    expect(state.current.layout?.breadboard).toEqual([i / 10, 0])
  }
  expect(travel(state, true)).toBe(state)
  expect(state.redo).toHaveLength(maxEdits)
  for (let i = 21; i <= 520; i++) {
    const previous = state.current
    state = travel(state, false)
    expect(state.current.parts).toBe(previous.parts)
    expect(state.current.wires).toBe(previous.wires)
    expect(state.current.layout?.breadboard).toEqual([i / 10, 0])
  }
  expect(travel(state, false)).toBe(state)
  state = travel(state, true)
  const branch = commit(state, example('open'))
  expect(branch.redo).toHaveLength(0)
  expect(travel(branch, true).current).toBe(state.current)
})
