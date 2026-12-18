import { defineConfig } from '@playwright/test'
import { referenceEnabled } from './tests/reference'
const binary = process.env.CHROMIUM_PATH
const privateReview = referenceEnabled(process.env)
export default defineConfig({
  testDir: 'tests',
  timeout: 30000,
  expect: { timeout: 3500 },
  workers: 1,
  reporter: 'list',
  preserveOutput: privateReview ? 'never' : 'always',
  use: {
    baseURL: 'http://127.0.0.1:4261',
    viewport: { width: 1440, height: 940 },
    launchOptions: { executablePath: binary },
  },
  // The private test starts only its own loopback service on a fresh port.
  webServer: privateReview
    ? undefined
    : {
        command: 'npm run preview -- --host 127.0.0.1 --port 4261 --strictPort',
        url: 'http://127.0.0.1:4261',
        reuseExistingServer: false,
      },
})
