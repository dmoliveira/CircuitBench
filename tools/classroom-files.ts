import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { pathToFileURL } from 'node:url'
import { chromium } from '@playwright/test'
import { strToU8, unzipSync, zipSync } from 'fflate'

export const hash = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex')
export const options = { mtime: new Date(2026, 11, 15), level: 9 as const }

export async function classroomFiles(
  out: string,
  files: Record<string, Uint8Array>,
  worksheet: string,
  pages: number,
) {
  const browser = await chromium.launch()
  try {
    const page = await browser.newPage()
    await page.goto(pathToFileURL(worksheet).href)
    await page
      .locator('img')
      .evaluateAll((images) => Promise.all(images.map((img) => (img as HTMLImageElement).decode())))
    const raw = await page.pdf({ preferCSSPageSize: true, printBackground: true })
    // Chromium stamps the first PDF object with wall time. Blank those
    // entries in place to keep the cross-reference offsets unchanged.
    const header = raw.subarray(0, raw.indexOf('endobj'))
    const stable = header
      .toString('latin1')
      .replace(/\/(?:Creation|Mod)Date \([^)]*\)/g, (s) => ' '.repeat(s.length))
    header.write(stable, 'latin1')
    assert.equal(raw.toString('latin1').match(/\/Type \/Page\b/g)?.length, pages)
    files['Printable worksheet and key.pdf'] = raw
  } finally {
    await browser.close()
  }

  files.SHA256SUMS = strToU8(
    Object.keys(files)
      .sort()
      .map((name) => `${hash(files[name])}  ${name}\n`)
      .join(''),
  )
  const bundle = zipSync(files, options)
  const verify = unzipSync(bundle)
  for (const [name, bytes] of Object.entries(files)) assert.equal(hash(verify[name]), hash(bytes), name)
  mkdirSync(dirname(out), { recursive: true })
  writeFileSync(`${out}.pdf`, files['Printable worksheet and key.pdf'])
  writeFileSync(`${out}-Classroom.zip`, bundle)
  console.log(`${hash(bundle)}  ${out}-Classroom.zip`)
}
