import { checkLamp, type CheckMode } from './checkLamp'
import { compareContacts } from './compareContacts'
import { compareSampling, type Pulse } from './sampling'
import { sha } from '../schema/project'
import type { Circuit } from '../topology'

type Build = { image: string; hash: string }
export type CheckRequest = { kind: 'lamp'; circuit: Circuit; mode: CheckMode } & Build
export type TimingRequest = { kind: 'timing'; circuit: Circuit; pulse: Pulse; builds: [Build, Build] }
export type SwitchRequest = {
  kind: 'switches'
  circuit: Circuit
  pattern: number
  builds: [Build, Build]
}
export type ExperimentRequest = CheckRequest | TimingRequest | SwitchRequest

async function verified({ image, hash }: Build) {
  if ((await sha(image)) !== hash) throw Error('The executable hash does not match this build.')
  return image
}

// One disposable worker per check. No boot shares the bench CPU,
// recorded inputs, triggers, project history or the learner's measurements.
self.onmessage = async ({ data }: MessageEvent<ExperimentRequest>) => {
  try {
    if (data.kind === 'lamp') postMessage(checkLamp(data.circuit, await verified(data), data.mode))
    else {
      const [a, b] = data.builds
      const images = await Promise.all([verified(a), verified(b)])
      postMessage(
        data.kind === 'timing'
          ? compareSampling(data.circuit, data.pulse, images)
          : compareContacts(data.circuit, data.pattern, images),
      )
    }
  } catch (error) {
    postMessage({
      unavailable: error instanceof Error ? error.message : String(error),
    })
  }
}
