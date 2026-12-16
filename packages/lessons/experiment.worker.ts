import { checkLamp, type CheckMode } from './checkLamp'
import { compareSampling, type Pulse } from './sampling'
import { sha } from '../schema/project'
import type { Circuit } from '../topology'

type Build = { image: string; hash: string }
export type CheckRequest = { kind: 'lamp'; circuit: Circuit; mode: CheckMode } & Build
export type TimingRequest = { kind: 'timing'; circuit: Circuit; pulse: Pulse; builds: [Build, Build] }

async function verified({ image, hash }: Build) {
  if ((await sha(image)) !== hash) throw Error('The executable hash does not match this build.')
  return image
}

// One disposable worker per check. No boot shares the bench CPU,
// recorded inputs, triggers, project history or the learner's measurements.
self.onmessage = async ({ data }: MessageEvent<CheckRequest | TimingRequest>) => {
  try {
    if (data.kind === 'timing') {
      const [a, b] = data.builds
      const images = await Promise.all([verified(a), verified(b)])
      postMessage(compareSampling(data.circuit, data.pulse, images))
    } else postMessage(checkLamp(data.circuit, await verified(data), data.mode))
  } catch (error) {
    postMessage({
      unavailable: error instanceof Error ? error.message : String(error),
    })
  }
}
