// P0 验收：数据安全、导入导出、迁移、历史版本、设置持久化与视口。运行：npm run test:e2e
const { test, expect } = require('@playwright/test')
const path = require('path')
const fs = require('fs')
const { pathToFileURL } = require('url')
const { APP, FIXTURES, LONG_TEXT, openApp, createStory, openStory, openPassage, replaceEditorText, measureEditor, readProjects, waitForProjectText, waitForProjectGone, collectErrors, downloadText } = require('./helpers')

const CONFIRM = 'dialog[open]:not([id])'

async function openSettings(page, tab) {
  await page.click('header [aria-label="更多操作"]')
  await page.click('ul.menu button:has-text("设置")')
  await page.waitForSelector('#setting-modal[open]')
  if (tab) await page.click(`#setting-modal .tab:has-text("${tab}")`)
}

async function closeSettings(page) {
  await page.keyboard.press('Escape')
  await page.waitForSelector('#setting-modal:not([open])', { state: 'attached' })
}

async function importFile(page, index, file) {
  if (await page.locator('#setting-modal[open]').count()) {
    await page.click('#setting-modal .tab:has-text("导入导出")')
  } else {
    await openSettings(page, '导入导出')
  }
  await page.locator('#setting-modal input[type=file]').nth(index).setInputFiles(file)
}

async function deleteStory(page, title) {
  const row = page.locator('div.relative.flex.items-center', { has: page.locator(`a:has-text("${title}")`) })
  await row.locator('[aria-label="更多操作"]').click()
  await row.locator('button:has-text("删除")').click()
  await page.click(`${CONFIRM} button.btn-error`)
}

function overflow(page) {
  return page.evaluate(() => {
    const de = document.documentElement
    const scroller = document.querySelector('.cm-scroller')
    return {
      page: de.scrollWidth - de.clientWidth,
      body: document.body.scrollWidth - document.body.clientWidth,
      editor: scroller ? scroller.scrollWidth - scroller.clientWidth : 0
    }
  })
}

function smallTargets(page) {
  return page.evaluate(() => {
    const list = []
    for (const el of document.querySelectorAll('button, a, input, select, textarea, [role=button]')) {
      // 只统计真正渲染出来的元素
      if (!el.checkVisibility({ visibilityProperty: true, opacityProperty: true })) continue
      // 表单控件放在 label 里时，实际可点区域是整个 label
      const target = el.closest('label') || el
      const r = target.getBoundingClientRect()
      // 正文中的行内链接不计入（它们不是主要操作）
      if (el.tagName === 'A' && getComputedStyle(el).display === 'inline' && el.closest('p')) continue
      if (r.height < 43.5) {
        list.push({
          tag: el.tagName.toLowerCase(),
          cls: String(el.className && el.className.baseVal !== undefined ? el.className.baseVal : el.className).slice(0, 50),
          text: (el.textContent || '').trim().slice(0, 16),
          w: Math.round(r.width),
          h: Math.round(r.height)
        })
      }
    }
    return list
  })
}

test('导出的 HTML 可脱离编辑器独立运行', async ({ page }) => {
  await openApp(page)
  await createStory(page, '导出')
  await openStory(page, '导出')
  const { text, name } = await downloadText(page, 'button[aria-label="导出"]')
  expect(name).toMatch(/\.html$/)
  expect((text.match(/<tw-storydata /g) || []).length).toBe(1)
  expect(text).toContain('creator="TweezeL"')
  expect(text).toContain('format="SugarCube"')

  const file = path.join(FIXTURES, 'exported.html')
  fs.writeFileSync(file, text)
  const game = await page.context().newPage()
  const errors = collectErrors(game)
  await game.goto(pathToFileURL(file).href)
  await expect(game.locator('body')).toContainText('起始段落')
  await game.click('a:has-text("about")')
  await expect(game.locator('body')).toContainText('关于')
  expect(errors).toEqual([])
  await game.close()
})

test('Twee 导出后可重新导入，正文保持完整', async ({ page }) => {
  await openApp(page)
  await createStory(page, '往返')
  await openStory(page, '往返')
  await openPassage(page, 'start')
  const special = '正文含 :: 符号\n第二行\n\n<<if $a is 1>>条件<</if>>\n[[about]]'
  await replaceEditorText(page, special)
  expect(await waitForProjectText(page, '正文含 :: 符号')).toBe(true)
  await page.click('header button[aria-label="返回"]')
  await page.click('a[href$="/global"] button')
  const { text, name } = await downloadText(page, 'button:has-text("导出为 Twee")')
  expect(name).toMatch(/\.twee$/)
  expect(text).toContain(':: StoryTitle\n往返')
  expect(text).toContain(':: StoryData')
  expect(text).toContain('"format": "SugarCube"')
  expect(text).toContain('"format-version": "2.37.3"')
  expect(text).toContain('正文含 :: 符号')

  const file = path.join(FIXTURES, 'roundtrip.twee')
  fs.writeFileSync(file, text)
  await page.click('header button[aria-label="返回"]')
  await page.click('header button[aria-label="返回"]')
  await importFile(page, 0, file)
  await page.click(`${CONFIRM} button.btn-primary`)
  expect(await waitForProjectText(page, '正文含 :: 符号')).toBe(true)
  const data = await readProjects(page)
  expect(data.story.length).toBe(1)
  expect(data.story[0].passage.length).toBe(2)
  expect(data.story[0].passage[0].data).toBe(special)
  expect(data.story[0].title).toBe('往返')
  expect(data.story[0].userScript).toContain('Type Your Own Javascript')
})

test('完整工程备份可导出并恢复；导入失败不破坏已有工程', async ({ page }) => {
  await openApp(page)
  await createStory(page, '甲')
  await createStory(page, '乙')
  await openSettings(page, '数据')
  const { text, name } = await downloadText(page, 'button:has-text("备份全部工程")')
  expect(name).toMatch(/\.tweezeldata$/)
  const backup = JSON.parse(text)
  expect(backup.map((s) => s.title)).toEqual(['甲', '乙'])
  await closeSettings(page)

  await deleteStory(page, '甲')
  await deleteStory(page, '乙')
  await expect(page.locator('a[href^="/tweezel/story/"]')).toHaveCount(0)

  const good = path.join(FIXTURES, 'backup-all.tweezeldata')
  fs.writeFileSync(good, text)
  const bad = path.join(FIXTURES, 'broken.tweezeldata')
  fs.writeFileSync(bad, '{这不是 JSON')
  const wrong = path.join(FIXTURES, 'wrong-shape.tweezeldata')
  fs.writeFileSync(wrong, JSON.stringify([{ title: 'x' }]))

  await importFile(page, 2, bad)
  await expect(page.locator('a[href^="/tweezel/story/"]')).toHaveCount(0)
  await importFile(page, 2, wrong)
  await expect(page.locator('a[href^="/tweezel/story/"]')).toHaveCount(0)
  await importFile(page, 2, good)
  await expect(page.locator('a[href^="/tweezel/story/"]')).toHaveCount(2)
  await closeSettings(page)
  await expect(page.locator('a[href^="/tweezel/story/"]:has-text("甲")')).toBeVisible()
  await expect(page.locator('a[href^="/tweezel/story/"]:has-text("乙")')).toBeVisible()
})

test('删除工程与段落需要确认，取消后数据不变', async ({ page }) => {
  await openApp(page)
  await createStory(page, '确认')
  const row = page.locator('div.relative.flex.items-center', { has: page.locator('a:has-text("确认")') })
  await row.locator('[aria-label="更多操作"]').click()
  await row.locator('button:has-text("删除")').click()
  await page.click(`${CONFIRM} button.btn-ghost`)
  await expect(page.locator('a[href^="/tweezel/story/"]')).toHaveCount(1)

  await openStory(page, '确认')
  const item = page.locator('div.relative.flex.items-center', { has: page.locator('a:has-text("about")') })
  await item.locator('[aria-label="更多操作"]').click()
  await item.locator('button:has-text("删除")').click()
  await page.click(`${CONFIRM} button.btn-ghost`)
  await expect(page.locator('a[href*="/edit/"]')).toHaveCount(2)
  await item.locator('[aria-label="更多操作"]').click()
  await item.locator('button:has-text("删除")').click()
  await page.click(`${CONFIRM} button.btn-error`)
  await expect(page.locator('a[href*="/edit/"]')).toHaveCount(1)
  expect(await waitForProjectGone(page, '"name":"about"')).toBe(true)
})

test('首次运行会迁移旧版本 localStorage 数据，旧键保持不变', async ({ page }) => {
  await openApp(page)
  const legacy = JSON.stringify({
    counter: 0,
    storyId: 0,
    story: [{
      title: '旧工程',
      ifid: 'LEGACY-IFID-1',
      startNode: '1',
      userStyle: '/* old */',
      userScript: '// old',
      storyformats: 'sugarcube-2',
      imageList: [],
      customFormatUrl: '',
      passage: [
        { name: 'start', pid: '1', data: '旧版本的第一段', error: [] },
        { name: 'about', pid: '2' }
      ]
    }],
    theme: 'garden',
    codeDarkTheme: false,
    detectErrPassage: false,
    askInstall: false,
    storyFormatList: [{ val: 'sugarcube-2', finishGet: true, data: { source: 'x'.repeat(2000) } }]
  })
  await page.evaluate((raw) => localStorage.setItem('story', raw), legacy)
  await page.reload()
  await page.waitForSelector('a[href^="/tweezel/story/"]:has-text("旧工程")')
  expect(await page.evaluate(() => localStorage.getItem('story'))).toBe(legacy)
  const data = await readProjects(page)
  expect(data.story[0].passage[1].data).toBe('')
  expect(data.story[0].passage[1].tags).toBe('')
  expect(JSON.stringify(data)).not.toContain('xxxx')
  await expect(page.locator('[data-theme="garden"]').first()).toBeAttached()
  await openStory(page, '旧工程')
  await openPassage(page, 'start')
  expect((await measureEditor(page)).text).toBe('旧版本的第一段')
})

test('历史版本：创建、恢复、删除', async ({ page }) => {
  await openApp(page)
  await createStory(page, '历史')
  await openStory(page, '历史')
  await openPassage(page, 'start')
  await replaceEditorText(page, '第一版内容')
  expect(await waitForProjectText(page, '第一版内容')).toBe(true)
  await page.click('header button[aria-label="返回"]')
  await page.click('a[href$="/global"] button')
  await page.click('.tab:has-text("历史版本")')
  await page.fill('input[placeholder*="备注"]', '手动版本')
  await page.click('button:has-text("创建历史版本")')
  await expect(page.locator('li', { hasText: '手动版本' })).toHaveCount(1)

  await page.click('header button[aria-label="返回"]')
  await openPassage(page, 'start')
  await replaceEditorText(page, '第二版内容')
  expect(await waitForProjectText(page, '第二版内容')).toBe(true)
  await page.click('header button[aria-label="返回"]')
  await page.click('a[href$="/global"] button')
  await page.click('.tab:has-text("历史版本")')
  await page.locator('li', { hasText: '手动版本' }).locator('button:has-text("恢复")').click()
  await page.click(`${CONFIRM} button.btn-primary`)
  await expect(page.locator('li')).toHaveCount(2)
  expect(await waitForProjectText(page, '第一版内容')).toBe(true)
  const data = await readProjects(page)
  expect(data.story[0].passage[0].data).toBe('第一版内容')

  await page.locator('li', { hasText: '操作前备份' }).locator('button:has-text("删除")').click()
  await page.click(`${CONFIRM} button.btn-error`)
  await expect(page.locator('li')).toHaveCount(1)
})

test('编辑器显示设置与语言可调整并持久化', async ({ page }) => {
  await openApp(page)
  await createStory(page, '设置')
  await openStory(page, '设置')
  await openPassage(page, 'start')
  await page.click('header button[aria-label="标签"]')
  await page.click('#additional-modal .tab:has-text("显示")')
  const setRange = (label, value) => page.locator(`#additional-modal label:has-text("${label}") input[type=range]`).evaluate((el, v) => {
    el.value = v
    el.dispatchEvent(new Event('input', { bubbles: true }))
  }, value)
  await setRange('字号', '20')
  await setRange('行高', '2')
  await page.locator('#additional-modal label:has-text("显示行号") input').check()
  await page.locator('#additional-modal label:has-text("深色主题") input').uncheck()
  await page.keyboard.press('Escape')
  const before = await measureEditor(page)
  expect(before.fontSize).toBe('20px')
  expect(before.lineHeight).toBe('40px')
  expect(before.gutterDisplay).not.toBe('none')

  await page.reload()
  await page.waitForSelector('.cm-content')
  const after = await measureEditor(page)
  expect(after.fontSize).toBe('20px')
  expect(after.lineHeight).toBe('40px')
  expect(after.gutterDisplay).not.toBe('none')

  await page.click('header button[aria-label="返回"]')
  await page.click('header button[aria-label="返回"]')
  await openSettings(page, '界面')
  await page.selectOption('#setting-modal select', 'en')
  await closeSettings(page)
  await expect(page.locator('ul.menu button:has-text("Setting")')).toBeAttached()
  await page.reload()
  await page.waitForSelector('.tw-fab')
  await page.click('header [aria-label="More actions"]')
  await expect(page.locator('ul.menu button:has-text("Setting")')).toBeVisible()
})

test('保存失败时显示提示，可重试，编辑内容不丢失', async ({ page }) => {
  await openApp(page)
  await createStory(page, '失败')
  await openStory(page, '失败')
  await openPassage(page, 'start')
  await page.evaluate(() => {
    window.__put = IDBObjectStore.prototype.put
    IDBObjectStore.prototype.put = function () {
      throw new DOMException('quota', 'QuotaExceededError')
    }
  })
  await replaceEditorText(page, '保存失败时的内容')
  await expect(page.locator('[role=alert]')).toContainText('存储空间已满')
  expect((await measureEditor(page)).text).toBe('保存失败时的内容')
  await page.evaluate(() => {
    IDBObjectStore.prototype.put = window.__put
  })
  await page.click('[role=alert] button:has-text("重试")')
  expect(await waitForProjectText(page, '保存失败时的内容')).toBe(true)
  await expect(page.locator('[role=alert]')).toHaveCount(0)
})

for (const [width, height] of [[360, 800], [390, 844], [430, 932], [768, 1024], [1280, 800]]) {
  test(`${width}px 视口：无横向溢出，主要按钮触摸区域不小于 44px`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await openApp(page)
    expect(await overflow(page)).toEqual({ page: 0, body: 0, editor: 0 })
    expect(await smallTargets(page)).toEqual([])
    await createStory(page, '视口')
    await openStory(page, '视口')
    expect(await overflow(page)).toEqual({ page: 0, body: 0, editor: 0 })
    expect(await smallTargets(page)).toEqual([])
    await openPassage(page, 'start')
    await replaceEditorText(page, LONG_TEXT)
    const editor = await overflow(page)
    expect(editor.page).toBe(0)
    expect(editor.body).toBe(0)
    expect(editor.editor).toBeLessThanOrEqual(1)
    expect(await smallTargets(page)).toEqual([])
    await page.click('header button[aria-label="标签"]')
    await page.waitForSelector('#additional-modal[open]')
    expect((await overflow(page)).page).toBe(0)
    expect(await smallTargets(page)).toEqual([])
  })
}
