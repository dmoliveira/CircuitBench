import type { Frame } from '../../packages/runtime/frame'
import type { Part } from '../../packages/topology'
import { ranges, setting } from './LiveControl'

// Describe the applied setting, including during a replay. Name both DIP
// contacts explicitly so the reader doesn't have to guess the bit order.
export function condition(p: Part, f: Frame) {
  const value = setting(p, f)
  const state = (bit: number) => (value & bit ? 'closed' : 'open')
  if (p.kind === 'dip') return `${p.id}.1 ${state(1)} · ${p.id}.2 ${state(2)}`
  if (p.kind === 'toggle') return `${p.id} ${state(1)}`
  const unit = ranges[p.kind]?.unit ?? ''
  return `${p.id} ${value}${unit === '%' ? '' : ' '}${unit}`
}
