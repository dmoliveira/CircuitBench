import { bounceUs } from '../topology/button'

export type PressPattern = {
  name: string
  ms: number[]
  noisy?: boolean
  goal?: 'follow' | 'reject' | 'explore'
}

// Timer0 overflows every 1.024 ms on this Uno. A 20-count wait can
// include a two-count update; allow for the initial phase and polling.
export const debounceWindow = { minMs: 18.4, maxMs: 21 }

// Use the same reset-relative deadlines for the instrument and the checker.
// 05 deliberately depends on clock and polling phase, so has no pass target.
export const contactPatterns: PressPattern[] = [
  { name: '01 Clean', ms: [45, 100], goal: 'follow' },
  { name: '02 Bounce', ms: [45, 100], noisy: true, goal: 'follow' },
  { name: '03 Short tap', ms: [30, 42], noisy: true, goal: 'reject' },
  { name: '04 Double', ms: [30, 76, 120, 178], noisy: true, goal: 'follow' },
  { name: '05 Phase test', ms: [29, 48.5, 90, 109.5], goal: 'explore' },
]

export function contactsAt(pattern: PressPattern, index: number) {
  const offsets = pattern.noisy ? [0, ...bounceUs] : [0]
  return offsets.map((us, i) => ({
    cycle: (pattern.ms[index] * 1000 + us) * 16,
    value: 1 - ((index + i) % 2),
  }))
}

export function contactSchedule(pattern: PressPattern, id = 'SW1') {
  return pattern.ms.flatMap((_, i) => contactsAt(pattern, i).map((edge) => ({ id, ...edge })))
}

// Allow the final response and queued UART bytes to finish.
export const contactEnd = (pattern: PressPattern) => (pattern.ms.at(-1)! + 100) * 16000
