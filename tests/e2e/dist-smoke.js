// 生产构建冒烟测试：Service Worker、故事格式预缓存、离线重新加载后仍可编辑与运行。
// 用法：先 npm run build，再 node tests/e2e/serve-dist.js，然后 node tests/e2e/dist-smoke.js
const { chromium } = require('playwright')

;(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true })
  const context = await browser.newContext({ viewport: { width: 360, height: 800 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, locale: 'zh-CN' })
  const page = await context.newPage()
  const pageErrors = []
  page.on('pageerror', (error) => pageErrors.push(String(error)))
  const base = process.env.BASE_URL || 'http://localhost:8090/tweezel/'
  const body = page.frameLocator('#storyWindow').locator('body')

  await page.goto(base)
  await page.waitForSelector('.tw-fab')
  const sw = await page.evaluate(async () => {
    const registration = await navigator.serviceWorker.ready
    return { scope: registration.scope, active: !!registration.active }
  })
  const manifest = await page.evaluate(async () => {
    const link = document.querySelector('link[rel=manifest]')
    const data = await (await fetch(link.href)).json()
    const icon = await fetch(new URL(data.icons[0].src, link.href).href, { method: 'HEAD' })
    return { start_url: data.start_url, scope: data.scope, icon: data.icons[0].src, iconStatus: icon.status }
  })

  await page.click('.tw-fab')
  await page.fill('dialog#create-modal input', '生产构建')
  await page.click('dialog#create-modal .btn-success')
  await page.click('a[href^="/tweezel/story/"]')
  await page.click('button[aria-label="运行"]')
  await page.waitForSelector('iframe#storyWindow')
  await body.filter({ hasText: '起始段落' }).waitFor({ timeout: 30000 })

  // 断网后重新加载：应用外壳与故事格式都应来自缓存，工程数据仍在
  await context.setOffline(true)
  await page.goto(base)
  await page.waitForSelector('.tw-fab')
  const offlineStories = await page.locator('a[href^="/tweezel/story/"]').count()
  const storyHref = await page.locator('a[href^="/tweezel/story/"]').first().getAttribute('href')
  await page.click('a[href^="/tweezel/story/"]')
  await page.click('button[aria-label="运行"]')
  await page.waitForSelector('iframe#storyWindow')
  await body.filter({ hasText: '起始段落' }).waitFor({ timeout: 30000 })

  // 离线时直接打开深层链接：应由 Service Worker 的导航回退提供应用外壳
  await page.goto(new URL(storyHref + '/world', base).href)
  await page.waitForSelector('button[role=tab]')

  console.log(JSON.stringify({ sw, manifest, onlinePlay: true, offlineStories, offlinePlay: true, offlineDeepLink: true, pageErrors }, null, 2))
  await browser.close()
})().catch((error) => {
  console.error('DIST_SMOKE_FAILED ' + String((error && error.message) || error).split('\n')[0])
  process.exitCode = 1
})
