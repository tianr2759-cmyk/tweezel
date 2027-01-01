// Playwright 配置：使用本机 Chrome，以手机视口运行；开发服务器已在运行时直接复用。
const { defineConfig } = require('@playwright/test')

module.exports = defineConfig({
  testDir: './tests/e2e',
  timeout: 120000,
  expect: { timeout: 15000 },
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: process.env.BASE_URL || 'http://localhost:8080',
    channel: 'chrome',
    headless: true,
    viewport: { width: 360, height: 800 },
    deviceScaleFactor: 3,
    isMobile: true,
    hasTouch: true,
    locale: 'zh-CN'
  },
  webServer: {
    command: 'npm run dev',
    url: 'http://localhost:8080/tweezel/',
    reuseExistingServer: true,
    timeout: 180000
  }
})
