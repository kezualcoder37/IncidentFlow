import { defineConfig } from '@playwright/test'

const baseURL = 'http://127.0.0.1:4392'
export default defineConfig({
  testDir: 'tests',
  testMatch: '**/*.spec.js',
  workers: 1,
  timeout: 45000,
  use: { baseURL, viewport: { width: 1440, height: 960 } },
  webServer: {
    command: 'node server/start.js',
    url: baseURL + '/api/health',
    timeout: 180000,
    env: { NODE_ENV: 'test', PORT: '4392', HOST: '127.0.0.1', ENABLE_DEMO: 'true' },
  },
})
