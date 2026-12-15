import { checkLamp, type CheckMode, type LampCheck } from './checkLamp'
import { sha } from '../schema/project'
import type { Circuit } from '../topology'

export type CheckRequest = { circuit: Circuit; image: string; hash: string; mode?: CheckMode }

// One disposable worker per check. No boot shares the bench CPU,
// recorded inputs, triggers, project history or the learner's measurements.
self.onmessage = async ({ data }: MessageEvent<CheckRequest>) => {
  try {
    if ((await sha(data.image)) !== data.hash)
      throw Error('The executable hash does not match this build.')
    postMessage(checkLamp(data.circuit, data.image, data.mode))
  } catch (error) {
    postMessage({
      unavailable: error instanceof Error ? error.message : String(error),
    } satisfies LampCheck)
  }
}
