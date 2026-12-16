import { useEffect, useState } from 'react'
import type {
  CheckRequest,
  ExperimentRequest as Request,
  SwitchRequest,
  TimingRequest,
} from '../../packages/lessons/experiment.worker'
import type { LampCheck } from '../../packages/lessons/checkLamp'
import type { SwitchComparison } from '../../packages/lessons/compareContacts'
import type { Comparison } from '../../packages/lessons/sampling'

type Result = LampCheck | Comparison | SwitchComparison

// A disposable worker keeps experiments separate from the bench CPU.
// Changing the request cancels the old boot and hides its readings immediately.
export function useExperiment(request: CheckRequest | undefined): LampCheck | undefined
export function useExperiment(request: TimingRequest): Comparison | undefined
export function useExperiment(request: SwitchRequest): SwitchComparison | undefined
export function useExperiment(request?: Request) {
  const [response, update] = useState<{ request: Request; result: Result }>()
  useEffect(() => {
    if (!request) return
    let worker: Worker | undefined
    function stop() {
      clearTimeout(start)
      clearTimeout(timeout)
      if (worker) {
        worker.onmessage = worker.onerror = worker.onmessageerror = null
        worker.terminate()
      }
    }
    const failed = () => {
      stop()
      update({
        request,
        result: { unavailable: 'Could not load the experiment. Reconnect and reload the bench.' },
      })
    }
    // Coalesce slider movement before paying for two cold boots.
    const start = setTimeout(
      () => {
        try {
          worker = new Worker(new URL('../../packages/lessons/experiment.worker.ts', import.meta.url), {
            type: 'module',
          })
          worker.onmessage = ({ data }: MessageEvent<Result>) => {
            stop()
            update({ request, result: data })
          }
          worker.onerror = worker.onmessageerror = failed
          worker.postMessage(request)
        } catch {
          failed()
        }
      },
      request.kind === 'timing' ? 110 : 0,
    )
    const timeout = setTimeout(() => {
      stop()
      update({
        request,
        result: { unavailable: 'Experiment timed out. Reduce unrelated switching and try again.' },
      })
    }, 15000)
    return stop
  }, [request])
  return response && response.request === request ? response.result : undefined
}
