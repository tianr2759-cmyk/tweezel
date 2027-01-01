// 浏览器测试的公共操作。界面语言固定为简体中文（上下文 locale 为 zh-CN）。
const path = require('path')
const fs = require('fs')

const APP = '/tweezel/'
const FIXTURES = path.join(__dirname, '..', 'fixtures', 'out')

const LONG_TEXT =
  '这是一个用于测试自动换行的超长中文段落，它不包含任何换行符，'.repeat(14) +
  'EnglishLongWordWithoutSpaces_'.repeat(8) +
  ' <<if $variable is true>>条件成立<</if>> [[目标段落]]'

async function openApp(page) {
  await page.goto(APP)
  await page.waitForSelector('.tw-fab')
}

async function createStory(page, title) {
  await page.click('.tw-fab')
  await page.fill('dialog#create-modal input', title)
  await page.click('dialog#create-modal .btn-success')
  await page.waitForSelector(`a[href^="${APP}story/"]:has-text("${title}")`)
}

async function openStory(page, title) {
  await page.click(`a[href^="${APP}story/"]:has-text("${title}")`)
  await page.waitForSelector(`a[href*="/edit/"]`)
}

async function openPassage(page, name) {
  await page.click(`a[href*="/edit/"]:has-text("${name}")`)
  await page.waitForSelector('.cm-content')
}

async function replaceEditorText(page, text) {
  await page.click('.cm-content')
  await page.keyboard.press('Control+A')
  await page.keyboard.press('Backspace')
  if (text) await page.keyboard.insertText(text)
}

function measureEditor(page) {
  return page.evaluate(() => {
    const content = document.querySelector('.cm-content')
    const scroller = document.querySelector('.cm-scroller')
    const editor = document.querySelector('.cm-editor')
    const gutter = document.querySelector('.cm-gutters')
    const de = document.documentElement
    return {
      text: content.textContent,
      lineWrapping: !!document.querySelector('.cm-lineWrapping'),
      whiteSpace: getComputedStyle(content).whiteSpace,
      overflowWrap: getComputedStyle(content).overflowWrap,
      scrollerOverflowX: scroller.scrollWidth - scroller.clientWidth,
      pageOverflowX: de.scrollWidth - de.clientWidth,
      editorHeight: editor.getBoundingClientRect().height,
      fontSize: getComputedStyle(editor).fontSize,
      lineHeight: getComputedStyle(scroller).lineHeight,
      gutterDisplay: gutter ? getComputedStyle(gutter).display : 'none'
    }
  })
}

// 直接读取 IndexedDB 中的工程数据（不经过界面）。
function readProjects(page) {
  return page.evaluate(() => new Promise((resolve, reject) => {
    const request = indexedDB.open('tweezel')
    request.onerror = () => reject(request.error)
    request.onsuccess = () => {
      const db = request.result
      const get = db.transaction('kv', 'readonly').objectStore('kv').get('projects')
      get.onerror = () => reject(get.error)
      get.onsuccess = () => {
        db.close()
        resolve(get.result ? JSON.parse(get.result.data) : null)
      }
    }
  }))
}

function waitForProjectText(page, text, timeout = 10000) {
  return page.evaluate(async ({ text, timeout }) => {
    const read = () => new Promise((resolve, reject) => {
      const request = indexedDB.open('tweezel')
      request.onerror = () => reject(request.error)
      request.onsuccess = () => {
        const db = request.result
        const get = db.transaction('kv', 'readonly').objectStore('kv').get('projects')
        get.onerror = () => reject(get.error)
        get.onsuccess = () => {
          db.close()
          resolve(get.result ? get.result.data : '')
        }
      }
    })
    const start = Date.now()
    while (Date.now() - start < timeout) {
      if ((await read()).includes(text)) return true
      await new Promise((r) => setTimeout(r, 150))
    }
    return false
  }, { text, timeout })
}

function waitForProjectGone(page, text, timeout = 10000) {
  return page.evaluate(async ({ text, timeout }) => {
    const read = () => new Promise((resolve, reject) => {
      const request = indexedDB.open('tweezel')
      request.onerror = () => reject(request.error)
      request.onsuccess = () => {
        const db = request.result
        const get = db.transaction('kv', 'readonly').objectStore('kv').get('projects')
        get.onerror = () => reject(get.error)
        get.onsuccess = () => {
          db.close()
          resolve(get.result ? get.result.data : '')
        }
      }
    })
    const start = Date.now()
    while (Date.now() - start < timeout) {
      if (!(await read()).includes(text)) return true
      await new Promise((r) => setTimeout(r, 150))
    }
    return false
  }, { text, timeout })
}

function collectErrors(page) {
  const errors = []
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text())
  })
  page.on('pageerror', (error) => errors.push(String(error)))
  return errors
}

async function downloadText(page, clickSelector) {
  const [download] = await Promise.all([page.waitForEvent('download'), page.click(clickSelector)])
  const file = await download.path()
  return { name: download.suggestedFilename(), text: fs.readFileSync(file, 'utf8') }
}

module.exports = { APP, FIXTURES, LONG_TEXT, openApp, createStory, openStory, openPassage, replaceEditorText, measureEditor, readProjects, waitForProjectText, waitForProjectGone, collectErrors, downloadText }
