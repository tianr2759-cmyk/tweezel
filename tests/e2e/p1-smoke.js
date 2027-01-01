// P1 界面冒烟：打开工具栏与六个面板，截图并收集运行时错误。
// 用法：开发服务器运行时执行 node tests/e2e/p1-smoke.js
const { chromium } = require('playwright')
const path = require('path')
const fs = require('fs')

const PANELS = [['link', '链接'], ['variable', '变量'], ['condition', '条件'], ['macro', '宏'], ['template', '模板'], ['check', '检定']]

;(async () => {
  const out = path.join(__dirname, '..', 'baseline', 'after-run', 'screenshots')
  fs.mkdirSync(out, { recursive: true })
  const browser = await chromium.launch({ channel: 'chrome', headless: true })
  const context = await browser.newContext({ viewport: { width: 360, height: 800 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, locale: 'zh-CN' })
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', (error) => errors.push('PAGEERROR ' + String(error)))
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push('CONSOLE ' + message.text())
  })

  await page.goto(process.env.BASE_URL || 'http://localhost:8080/tweezel/')
  await page.waitForSelector('.tw-fab')
  await page.click('.tw-fab')
  await page.fill('dialog#create-modal input', 'P1')
  await page.click('dialog#create-modal .btn-success')
  await page.click('a[href^="/tweezel/story/"]')
  await page.click('a[href*="/edit/"]:has-text("start")')
  await page.waitForSelector('.cm-content')
  await page.click('.cm-content')
  await page.keyboard.press('Control+A')
  await page.keyboard.press('Backspace')
  await page.keyboard.insertText('你来到集市。\n<<set $gold to 5>>\n[[酒馆]]')
  await page.waitForTimeout(600)

  const tools = await page.locator('[role=toolbar] button').allInnerTexts()
  const decorated = await page.evaluate(() => ({
    macro: document.querySelectorAll('.tw-tok-macro').length,
    variable: document.querySelectorAll('.tw-tok-variable').length,
    link: document.querySelectorAll('.tw-tok-link').length
  }))
  await page.screenshot({ path: path.join(out, 'p1-editor-360.png') })

  const opened = []
  for (const [id, label] of PANELS) {
    await page.click('[role=toolbar] button[aria-label="' + label + '"]')
    await page.waitForTimeout(400)
    const visible = await page.locator('section[aria-label]').count()
    opened.push(id + ':' + visible)
    await page.screenshot({ path: path.join(out, 'p1-panel-' + id + '-360.png') })
    if (visible > 0) await page.click('section[aria-label] button[aria-label="关闭面板"]')
    await page.waitForTimeout(200)
  }

  await page.click('header button[aria-label*="模式"]')
  await page.waitForTimeout(400)
  const codeMode = await page.evaluate(() => ({
    lineNumbers: !!document.querySelector('.cm-lineNumbers') && getComputedStyle(document.querySelector('.cm-lineNumbers')).display !== 'none',
    highlighted: document.querySelectorAll('.cm-content span[class*="tok-"], .cm-content span[class*="ͼ"]').length,
    storyTokens: document.querySelectorAll('.tw-tok-macro').length
  }))
  await page.screenshot({ path: path.join(out, 'p1-code-mode-360.png') })

  console.log(JSON.stringify({ tools, decorated, opened, codeMode, errors }, null, 2))
  await browser.close()
})().catch((error) => {
  console.error('P1_SMOKE_FAILED ' + String((error && error.message) || error).split('\n')[0])
  process.exitCode = 1
})