import type { Page } from '@playwright/test'

// Install before navigation. Keep the old frame visible to the app until
// the test releases the first wiring change to the real simulation worker.
export async function holdEdit(page: Page) {
  await page.addInitScript(() => {
    const post = Worker.prototype.postMessage
    Worker.prototype.postMessage = function (data) {
      if (data.type !== 'edit') return Reflect.apply(post, this, arguments)
      Worker.prototype.postMessage = post
      window.addEventListener('apply-edit', () => post.call(this, data), { once: true })
    }
  })
  return () => page.evaluate(() => window.dispatchEvent(new Event('apply-edit')))
}
