import { teachingModels } from '../board-c3'
import { profiles, type Circuit } from '../topology'
import { ticksPerSecond } from './clock'

export { ticksPerSecond }
export const maxReplayTicks = 1800 * ticksPerSecond
export const maxReplayEvents = 4096
export type ReplayIssue = 'duration' | 'events' | 'serial' | 'rewired'

export function replayEngine({ circuit: { board }, image }: { circuit: Circuit; image: string }) {
  const { target, traceEngine, version, timeBase } = profiles[board]
  return {
    target,
    engine: traceEngine,
    engineVersion: version,
    timeBase,
    ticksPerSecond,
    ...(board === 'c3' && teachingModels(image)),
  }
}
