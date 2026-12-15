export const local = location.origin === 'http://127.0.0.1:4397'

// The companion must always load the build serving its native endpoints.
export function enableOffline(path: string) {
  if (import.meta.env.PROD && !local && 'serviceWorker' in navigator) {
    navigator.serviceWorker.register(path).catch((e) => console.warn('Offline cache unavailable:', e))
  }
}
