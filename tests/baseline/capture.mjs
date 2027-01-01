// 基线采集脚本：用真实 Chrome 走一遍核心流程并量化记录当前行为。
// 用法：node tests/baseline/capture.mjs <输出子目录> <标签>
//   BASE_URL  默认 http://localhost:8080/tweezel/
// 依赖：开发服务器已在运行（npm run dev）。
import { chromium } from 'playwright'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const BASE = process.env.BASE_URL || 'http://localhost:8080/tweezel/'
const OUT = path.join(__dirname, process.argv[2] || 'out')
const LABEL = process.argv[3] || 'run'
fs.mkdirSync(path.join(OUT, 'screenshots'), { recursive: true })

const LONG_TEXT =
  '这是一个用于测试自动换行的超长中文段落，它不包含任何换行符，'.repeat(14) +
  'EnglishLongWordWithoutSpaces_'.repeat(8) +
  ' <<if $variable is true>>条件成立<</if>> [[目标段落]]'

const VIEWPORTS = [
  { width: 360, height: 800 },
  { width: 390, height: 844 },
  { width: 430, height: 932 },
  { width: 768, height: 1024 },
  { width: 1280, height: 800 }
]

const report = {
  label: LABEL,
  base: BASE,
  capturedAt: new Date().toISOString(),
  userAgent: null,
  consoleErrors: [],
  pageErrors: [],
  steps: {}
}

const measure = () => {
  const de = document.documentElement
  const q = (s) => document.querySelector(s)
  const rect = (el) => {
    if (!el) return null
    const r = el.getBoundingClientRect()
    return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) }
  }
  const scroller = q('.cm-scroller')
  const content = q('.cm-content')
  const cs = content ? getComputedStyle(content) : null
  const interactive = Array.from(document.querySelectorAll('button, a, input, select, textarea, [role=button]'))
    .filter((el) => {
      const r = el.getBoundingClientRect()
      const s = getComputedStyle(el)
      return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none'
    })
    .map((el) => {
      const r = el.getBoundingClientRect()
      return {
        tag: el.tagName.toLowerCase(),
        cls: (el.className && el.className.baseVal !== undefined ? el.className.baseVal : el.className || '').toString().slice(0, 60),
        w: Math.round(r.width),
        h: Math.round(r.height),
        text: (el.textContent || '').trim().slice(0, 20)
      }
    })
  return {
    innerWidth: window.innerWidth,
    innerHeight: window.innerHeight,
    docScrollWidth: de.scrollWidth,
    docClientWidth: de.clientWidth,
    bodyScrollWidth: document.body.scrollWidth,
    pageHorizontalOverflow: de.scrollWidth > de.clientWidth,
    cmScroller: scroller ? { sw: scroller.scrollWidth, cw: scroller.clientWidth, sh: scroller.scrollHeight, ch: scroller.clientHeight } : null,
    cmContent: content ? { sw: content.scrollWidth, cw: content.clientWidth } : null,
    cmEditorRect: rect(q('.cm-editor')),
    lineWrappingClass: !!q('.cm-lineWrapping'),
    whiteSpace: cs ? cs.whiteSpace : null,
    overflowWrap: cs ? cs.overflowWrap : null,
    fontSize: cs ? cs.fontSize : null,
    lineHeight: cs ? cs.lineHeight : null,
    fontFamily: cs ? cs.fontFamily : null,
    hasLineNumberGutter: !!q('.cm-gutters'),
    contentText: content ? content.textContent : null,
    smallTouchTargets: interactive.filter((i) => i.h < 44).slice(0, 40),
    interactiveCount: interactive.length
  }
}

const browser = await chromium.launch({ channel: 'chrome', headless: true })
const context = await browser.newContext({
  viewport: { width: 360, height: 800 },
  deviceScaleFactor: 3,
  isMobile: true,
  hasTouch: true,
  locale: 'zh-CN'
})
const page = await context.newPage()
page.on('console', (m) => {
  if (m.type() === 'error') report.consoleErrors.push(m.text().slice(0, 300))
})
page.on('pageerror', (e) => report.pageErrors.push(String(e).slice(0, 300)))
report.userAgent = await page.evaluate(() => navigator.userAgent)

// 1. 打开应用
await page.goto(BASE, { waitUntil: 'load' })
await page.waitForSelector('#app > div', { timeout: 30000 })
report.steps.home = { title: await page.title(), manifestHref: await page.evaluate(() => { const l = document.querySelector('link[rel=manifest]'); return l ? l.href : null }) }
if (report.steps.home.manifestHref) {
  try {
    const mf = await page.evaluate(async (u) => (await fetch(u)).json(), report.steps.home.manifestHref)
    report.steps.home.manifest = { name: mf.name, start_url: mf.start_url, scope: mf.scope, display: mf.display }
  } catch (e) {
    report.steps.home.manifest = { error: String(e) }
  }
}
await page.screenshot({ path: path.join(OUT, 'screenshots', `${LABEL}-home-360.png`) })

// 2. 新建工程
await page.click('div.btn-circle.absolute.bottom-5.right-5')
await page.fill('dialog#create-modal input', '基线测试')
await page.click('dialog#create-modal button.btn-success')
await page.waitForSelector('a[href*="/story/"]', { timeout: 10000 })

// 3. 进入工程 → 段落列表
await page.click('a[href*="/story/"]')
await page.waitForSelector('a[href*="/edit/"]', { timeout: 10000 })
await page.screenshot({ path: path.join(OUT, 'screenshots', `${LABEL}-passages-360.png`) })

// 4. 进入段落编辑器
await page.click('a[href*="/edit/"]')
await page.waitForSelector('.cm-content', { timeout: 15000 })
await page.click('.cm-content')
await page.keyboard.press('Control+A')
await page.keyboard.press('Backspace')
const before = await page.evaluate(measure)
report.steps.editorInitial = { ...before, contentText: undefined }

// 5. 逐字输入长文本并计时
const t0 = Date.now()
for (const ch of LONG_TEXT) {
  await page.keyboard.insertText(ch)
}
const typeMs = Date.now() - t0
report.steps.typing = {
  chars: LONG_TEXT.length,
  totalMs: typeMs,
  msPerChar: +(typeMs / LONG_TEXT.length).toFixed(2)
}

// 6. 持久化与文本一致性
report.steps.afterTyping = await page.evaluate((expected) => {
  const raw = localStorage.getItem('story')
  let parsed = null
  try { parsed = JSON.parse(raw) } catch (e) { /* ignore */ }
  const content = document.querySelector('.cm-content')
  return {
    localStorageKeyExists: raw !== null,
    localStorageChars: raw ? raw.length : 0,
    localStorageBytes: raw ? new Blob([raw]).size : 0,
    persistedTextEqualsInput: !!(parsed && parsed.story && parsed.story[0] && parsed.story[0].passage[0] && parsed.story[0].passage[0].data === expected),
    editorTextEqualsInput: !!content && content.textContent === expected,
    storyFormatList: parsed && parsed.storyFormatList ? parsed.storyFormatList.map((f) => ({ val: f.val, finishGet: !!f.finishGet, hasData: !!f.data })) : null
  }
}, LONG_TEXT)

// 7. 各视口布局
report.steps.viewports = {}
for (const vp of VIEWPORTS) {
  await page.setViewportSize(vp)
  await page.waitForTimeout(400)
  const m = await page.evaluate(measure)
  m.contentText = m.contentText === LONG_TEXT
  report.steps.viewports[`${vp.width}x${vp.height}`] = m
  await page.screenshot({ path: path.join(OUT, 'screenshots', `${LABEL}-editor-${vp.width}.png`) })
}
await page.setViewportSize({ width: 360, height: 800 })
await page.waitForTimeout(300)

// 8. 刷新后恢复
await page.reload({ waitUntil: 'load' })
await page.waitForSelector('.cm-content', { timeout: 15000 })
report.steps.afterReload = await page.evaluate((expected) => {
  const content = document.querySelector('.cm-content')
  return { editorTextEqualsInput: !!content && content.textContent === expected }
}, LONG_TEXT)

// 9. 预览（记录故事格式加载情况）
await page.goto(BASE, { waitUntil: 'load' })
await page.waitForSelector('a[href*="/story/"]', { timeout: 10000 })
await page.click('a[href*="/story/"]')
await page.waitForSelector('a[href*="/play"]', { timeout: 10000 })
await page.click('a[href*="/play"]')
await page.waitForTimeout(4000)
report.steps.play = await page.evaluate(() => ({
  hasIframe: !!document.querySelector('iframe#storyWindow'),
  iframeSrcdocLength: (document.querySelector('iframe#storyWindow') || {}).srcdoc ? document.querySelector('iframe#storyWindow').srcdoc.length : 0,
  bodyText: document.body.innerText.slice(0, 300)
}))

await browser.close()
const file = path.join(OUT, `${LABEL}.json`)
fs.writeFileSync(file, JSON.stringify(report, null, 2))
console.log('WROTE ' + file)
