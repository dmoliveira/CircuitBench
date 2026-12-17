// Keep only the two bounded archive operations in the optional browser chunk.
import { zipSync } from 'fflate'
export { unzipSync } from 'fflate'

// Use the classroom packs' fixed local date. ZIP stores calendar fields,
// not UTC: an offset here would change the bytes across time zones. An
// offline computer's clock may even be outside ZIP's supported year range.
export function zipFiles(files: Record<string, Uint8Array>) {
  return zipSync(files, { mtime: '2026-12-15T00:00:00', level: 9 })
}
