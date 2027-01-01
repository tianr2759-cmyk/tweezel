// 压力工程性能测量（独立脚本，不属于常规测试套件）。
// 用法：node tests/e2e/perf.js [工程文件]        默认 tests/fixtures/out/stress-2000.tweezeldata
//   MODE=new|original   BASE_URL=http://localhost:8080
// original 模式用于在原版 TweezeL 上做对照测量（界面选择器不同，且只能测量到输入与保存）。
const { chromium } = require('playwright')
const path = require('path')
const fs = require('fs')

const MODE = process.env.MODE || 'new'
const BASE = process.env.BASE_URL || 'http://localhost:8080'
const FIXTURE = path.resolve(process.argv[2] || 'tests/fixtures/out/stress-2000.tweezeldata')
const TYPE_CHARS = 200
const WATCHDOG_MS = Number(process.env.WATCHDOG_MS || 300000)
const SAMPLE = '黑鸦领的集市今天格外热闹，'

const round = (n) => Math.round(n * 10) / 10
const avg = (list) => (list.length ? list.reduce((a, b) => a + b, 0) / list.length : 0)

const started = Date.now()
let current = 'start'
let watchdog = null
const step = (label) => {
  current = label
  process.stderr.write(`[${((Date.now() - started) / 1000).toFixed(1)}s] ${label}\n`)
  clearTimeout(watchdog)
  watchdog = setTimeout(() => {
    process.stderr.write(`WATCHDOG: 步骤 "${current}" 超过 ${WATCHDOG_MS / 1000} 秒未完成\n`)
    process.exit(2)
  }, WATCHDOG_MS)
}

let browser = null

;(async () => {
  browser = await chromium.launch({ channel: 'chrome', headless: true })
  const context = await browser.newContext({ viewport: { width: 360, height: 800 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, locale: 'zh-CN' })
  const page = await context.newPage()
  page.setDefaultTimeout(30000)
  page.on('pageerror', (error) => process.stderr.write('PAGEERROR ' + String(error) + '\n'))
  page.on('console', (message) => {
    if (message.type() === 'error') process.stderr.write('CONSOLE_ERROR ' + message.text() + '\n')
  })
  const result = { mode: MODE, fixture: path.basename(FIXTURE), fixtureBytes: fs.statSync(FIXTURE).size, viewport: '360x800', typeChars: TYPE_CHARS }
  const time = async (label, fn) => {
    const t0 = Date.now()
    await fn()
    result[label] = Date.now() - t0
  }

  step('打开应用')
  await page.goto(BASE + '/tweezel/')
  if (MODE === 'new') {
    await page.waitForSelector('.tw-fab')
    await page.click('header [aria-label="更多操作"]')
    await page.click('ul.menu button:has-text("设置")')
    await page.click('#setting-modal .tab:has-text("导入导出")')
    step('导入工程')
    await time('importMs', async () => {
      await page.locator('#setting-modal input[type=file]').nth(2).setInputFiles(FIXTURE)
      await page.waitForSelector('a[href^="/tweezel/story/"]')
    })
    await page.keyboard.press('Escape')
    await page.evaluate(() => {
      const original = IDBObjectStore.prototype.put
      window.__puts = []
      IDBObjectStore.prototype.put = function (value) {
        const t0 = performance.now()
        const r = original.call(this, value)
        window.__puts.push({ ms: performance.now() - t0, bytes: value && value.data ? value.data.length : 0 })
        return r
      }
    })
  } else {
    // 原版的"全部工程"输入框只接受工程数组，这里用"单个工程"输入框
    await page.waitForSelector('#jsonfileinput', { state: 'attached' })
    step('导入工程')
    await time('importMs', async () => {
      await page.setInputFiles('#jsonfileinput', FIXTURE)
      await page.waitForSelector('a[href^="/tweezel/story/"]')
    })
    await page.evaluate(() => {
      const original = Storage.prototype.setItem
      window.__puts = []
      Storage.prototype.setItem = function (key, value) {
        const t0 = performance.now()
        const r = original.call(this, key, value)
        window.__puts.push({ ms: performance.now() - t0, bytes: String(value).length })
        return r
      }
    })
  }

  step('打开段落列表')
  await time('openStoryMs', async () => {
    await page.click('a[href^="/tweezel/story/"]')
    await page.waitForSelector('a[href*="/edit/"]')
  })
  result.passageRows = await page.locator('a[href*="/edit/"]').count()

  step('打开编辑器')
  await time('openEditorMs', async () => {
    await page.evaluate(() => {
      const links = document.querySelectorAll('a[href*="/edit/"]')
      links[Math.floor(links.length / 2)].click()
    })
    await page.waitForSelector('.cm-content')
  })

  step('逐字输入')
  await page.click('.cm-content')
  await page.keyboard.press('Control+End')
  await page.evaluate(() => { window.__puts.length = 0 })
  const latencies = []
  for (let i = 0; i < TYPE_CHARS; i++) {
    const t0 = Date.now()
    await page.keyboard.insertText(SAMPLE[i % SAMPLE.length])
    latencies.push(Date.now() - t0)
  }
  result.typing = {
    totalMs: latencies.reduce((a, b) => a + b, 0),
    msPerChar: round(avg(latencies)),
    maxMs: Math.max(...latencies)
  }

  step('等待自动保存')
  await page.waitForTimeout(1500)
  const puts = await page.evaluate(() => window.__puts)
  result.writes = {
    count: puts.length,
    avgMs: round(avg(puts.map((p) => p.ms))),
    maxMs: round(Math.max(0, ...puts.map((p) => p.ms))),
    lastBytes: puts.length ? puts[puts.length - 1].bytes : 0
  }

  if (MODE === 'new') {
    step('导出 HTML')
    await page.click('header button[aria-label="返回"]')
    await page.waitForSelector('a[href*="/edit/"]')
    const t0 = Date.now()
    const [download] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), page.click('button[aria-label="导出"]')])
    const file = await download.path()
    result.exportHtmlMs = Date.now() - t0
    result.exportHtmlBytes = fs.statSync(file).size

    step('导出 Twee')
    await page.click('header button[aria-label="返回"]')
    await page.waitForSelector('a[href*="/edit/"]')
    await page.click('a[href$="/global"] button')
    await page.waitForSelector('select')
    const t1 = Date.now()
    const [twee] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), page.click('button:has-text("导出为 Twee")')])
    const tweeFile = await twee.path()
    result.exportTweeMs = Date.now() - t1
    result.exportTweeBytes = fs.statSync(tweeFile).size
  }

  console.log(JSON.stringify(result, null, 2))
  fs.writeFileSync(path.join(path.dirname(FIXTURE), `perf-${MODE}-${path.basename(FIXTURE, '.tweezeldata')}.json`), JSON.stringify(result, null, 2))
  step('完成')
  clearTimeout(watchdog)
  await browser.close()
})().catch(async (error) => {
  clearTimeout(watchdog)
  process.stderr.write('PERF_FAILED ' + String((error && error.message) || error).split('\n')[0] + '\n')
  process.exitCode = 1
  if (browser) await browser.close().catch(() => {})
})
