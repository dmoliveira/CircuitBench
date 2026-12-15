import { defineConfig } from '@playwright/test'
const url = process.env.CB_URL
export default defineConfig({
  testDir: 'e2e',
  testMatch: /\.pw\.ts$/,
  timeout: 45000,
  workers: 2,
  use: {
    baseURL: url ?? 'http://127.0.0.1:4197/',
    viewport: { width: 1440, height: 900 },
    launchOptions: { args: ['--enable-unsafe-swiftshader'] },
    screenshot: 'only-on-failure',
  },
  webServer: url
    ? undefined
    : {
        command: 'npm run preview -- --port 4197 --strictPort',
        url: 'http://127.0.0.1:4197/',
        reuseExistingServer: !process.env.CI,
      },
})
