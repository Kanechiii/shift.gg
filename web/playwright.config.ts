import { defineConfig } from '@playwright/test'
const binary = process.env.CHROMIUM_PATH
export default defineConfig({
  testDir: 'tests',
  timeout: 30000,
  expect: { timeout: 3500 },
  workers: 1,
  reporter: 'list',
  use: {
    baseURL: 'http://127.0.0.1:4261',
    viewport: { width: 1440, height: 940 },
    launchOptions: { executablePath: binary },
  },
  webServer: {
    command: 'npm run preview -- --host 127.0.0.1 --port 4261 --strictPort',
    url: 'http://127.0.0.1:4261',
    reuseExistingServer: false,
  },
})
