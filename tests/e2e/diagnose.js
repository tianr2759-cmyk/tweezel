// 诊断脚本：列出应用运行期间所有失败的网络请求与控制台错误。用法：node tests/e2e/diagnose.js
const { chromium } = require('playwright')

;(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true })
  const context = await browser.newContext({ viewport: { width: 360, height: 800 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, locale: 'zh-CN' })
  const page = await context.newPage()
  page.on('response', (res) => {
    if (res.status() >= 400) console.log('HTTP ' + res.status() + ' ' + res.url())
  })
  page.on('requestfailed', (req) => console.log('FAILED ' + req.url() + ' ' + (req.failure() ? req.failure().errorText : '')))
  page.on('console', (m) => {
    if (m.type() === 'error') console.log('CONSOLE ' + m.text() + ' @ ' + (m.location().url || ''))
  })
  page.on('pageerror', (e) => console.log('PAGEERROR ' + String(e)))

  await page.goto('http://localhost:8080/tweezel/')
  await page.waitForSelector('.tw-fab')
  console.log('--- home loaded')
  await page.click('.tw-fab')
  await page.fill('dialog#create-modal input', '诊断')
  await page.click('dialog#create-modal .btn-success')
  await page.click('a[href^="/tweezel/story/"]')
  await page.waitForSelector('a[href*="/edit/"]')
  console.log('--- story opened')
  await page.click('button[aria-label="运行"]')
  await page.waitForSelector('iframe#storyWindow')
  await page.waitForTimeout(4000)
  console.log('--- played')
  await browser.close()
})()
