import { useEffect, useState } from 'react'
import { Check, Download, HardDrive } from 'lucide-react'
import { local } from './offline'

type CheckResult = { total: number; missing: number }

function inspect(worker: ServiceWorker, repair: boolean) {
  return new Promise<CheckResult | null>((resolve) => {
    const { port1, port2 } = new MessageChannel()
    const timeout = setTimeout(() => finish(null), repair ? 30000 : 8000)
    function finish(result: CheckResult | null) {
      clearTimeout(timeout)
      port1.close()
      resolve(result)
    }
    port1.onmessage = ({ data }) => finish(data)
    try {
      worker.postMessage({ type: 'offline-check', repair }, [port2])
    } catch {
      finish(null)
    }
  })
}

export function OfflineFiles() {
  const service = navigator.serviceWorker
  const [worker, setWorker] = useState(service?.controller)
  const [result, setResult] = useState<CheckResult | null>()
  const [busy, setBusy] = useState('')
  useEffect(() => {
    if (!service) return
    const changed = () => {
      setWorker(service.controller)
      setResult(undefined)
      setBusy('')
    }
    service.addEventListener('controllerchange', changed)
    return () => service.removeEventListener('controllerchange', changed)
  }, [service])
  if (local || !import.meta.env.PROD) return null
  const repair = !!result?.missing
  async function check() {
    if (!worker) return
    setBusy(repair ? 'Restoring files…' : 'Checking files…')
    const reading = await inspect(worker, repair)
    if (worker !== service.controller) return
    setResult(reading)
    setBusy('')
  }
  return (
    <section className="offlineFiles" aria-label="Offline lab">
      <div>
        <strong>Offline lab</strong>
        {worker && (
          <button onClick={check} disabled={!!busy}>
            {repair ? <Download /> : <HardDrive />}
            {busy || (repair ? 'Restore files' : 'Check files')}
          </button>
        )}
      </div>
      <p role="status">
        {!service ? (
          'Offline storage is unavailable in this browser.'
        ) : !worker ? (
          'Waiting for offline files. Stay connected during the first visit.'
        ) : result === null ? (
          'Could not check this version. Reconnect and reload the lab.'
        ) : !result ? (
          'Check the simulator, lessons and workbook on this device before going offline.'
        ) : repair ? (
          `${result.missing} of ${result.total} files missing or damaged. Restore them while online.`
        ) : (
          <>
            <Check /> Ready offline · {result.total} files verified
          </>
        )}
      </p>
      <small>For a copy of your own circuit, use Projects → Export .cbench.</small>
    </section>
  )
}
