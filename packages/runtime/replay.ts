import { profiles, type Board } from '../topology'

// This is the time unit of the input schedule, not a C3 hardware clock.
export const ticksPerSecond = 16_000_000
export const maxReplayTicks = 1800 * ticksPerSecond
export const maxReplayEvents = 4096
export type ReplayIssue = 'duration' | 'events' | 'serial' | 'rewired'

export function replayEngine(board: Board) {
  const { target, traceEngine, version, timeBase } = profiles[board]
  return { target, engine: traceEngine, engineVersion: version, timeBase, ticksPerSecond }
}
