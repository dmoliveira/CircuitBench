import { local } from './offline'

export async function request<T>(path: string, payload?: object): Promise<T> {
  if (!local) throw Error('Start the companion to use this tool')
  const response = await fetch('/api/' + path, {
    method: payload ? 'POST' : 'GET',
    body: payload && JSON.stringify(payload),
    headers: { 'Content-Type': 'application/json', 'X-CircuitBench': '1' },
    signal: AbortSignal.timeout(45000),
  })
  const data = await response.json()
  if (!response.ok) throw Error(data.error ?? 'Companion unavailable')
  return data
}
