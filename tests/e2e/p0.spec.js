// P0 验收：基础编辑体验与数据安全。运行：npm run test:e2e
const { test, expect } = require('@playwright/test')
const { APP, LONG_TEXT, openApp, createStory, openStory, openPassage, replaceEditorText, measureEditor, readProjects, waitForProjectText, collectErrors } = require('./helpers')

const FORMATS = [
  ['sugarcube-2', 'SugarCube 2'],
  ['harlowe-3', 'Harlowe 3'],
  ['harlowe-2', 'Harlowe 2'],
  ['harlowe-1', 'Harlowe'],
  ['chapbook-2', 'Chapbook 2'],
  ['chapbook-1', 'Chapbook 1'],
  ['snowman-2', 'Snowman 2'],
  ['snowman-1', 'Snowman 1']
]

test('启动后默认简体中文，可新建工程并进入段落列表', async ({ page }) => {
  const errors = collectErrors(page)
  await openApp(page)
  await expect(page.locator('header h1')).toHaveText('TweezeL')
  await expect(page.locator('header [aria-label="更多操作"]')).toBeVisible()
  await createStory(page, '测试工程')
  await openStory(page, '测试工程')
  await expect(page.locator('a[href*="/edit/"]')).toHaveCount(2)
  expect(errors).toEqual([])
})

test('剧情编辑器默认自动换行：不改文本、无横向滚动、可关闭并持久化', async ({ page }) => {
  await openApp(page)
  await createStory(page, '换行')
  await openStory(page, '换行')
  await openPassage(page, 'start')
  await replaceEditorText(page, LONG_TEXT)

  const on = await measureEditor(page)
  expect(on.text).toBe(LONG_TEXT)
  expect(on.lineWrapping).toBe(true)
  expect(on.whiteSpace).toBe('break-spaces')
  expect(on.overflowWrap).toBe('anywhere')
  expect(on.scrollerOverflowX).toBeLessThanOrEqual(1)
  expect(on.pageOverflowX).toBeLessThanOrEqual(0)
  expect(on.editorHeight).toBeGreaterThan(400)

  await page.click('header button[aria-label="标签"]')
  await page.click('#additional-modal .tab:has-text("显示")')
  await page.locator('#additional-modal label:has-text("剧情自动换行") input').uncheck()
  const off = await measureEditor(page)
  expect(off.text).toBe(LONG_TEXT)
  expect(off.lineWrapping).toBe(false)
  expect(off.scrollerOverflowX).toBeGreaterThan(100)

  await page.locator('#additional-modal label:has-text("剧情自动换行") input').check()
  await page.keyboard.press('Escape')
  await page.reload()
  await page.waitForSelector('.cm-content')
  const after = await measureEditor(page)
  expect(after.text).toBe(LONG_TEXT)
  expect(after.lineWrapping).toBe(true)
})

test('编辑内容自动保存到 IndexedDB，刷新后恢复，且不写旧键', async ({ page }) => {
  await openApp(page)
  await createStory(page, '保存')
  await openStory(page, '保存')
  await openPassage(page, 'start')
  await replaceEditorText(page, '自动保存测试内容')
  expect(await waitForProjectText(page, '自动保存测试内容')).toBe(true)
  expect(await page.evaluate(() => localStorage.getItem('story'))).toBeNull()
  await page.reload()
  await page.waitForSelector('.cm-content')
  expect((await measureEditor(page)).text).toBe('自动保存测试内容')
})

test('组合输入期间不重置编辑器、不提前保存，提交后文本正确', async ({ page, context }) => {
  await openApp(page)
  await createStory(page, '输入法')
  await openStory(page, '输入法')
  await openPassage(page, 'start')
  await replaceEditorText(page, '开头：')
  expect(await waitForProjectText(page, '开头：')).toBe(true)
  const client = await context.newCDPSession(page)
  await page.click('.cm-content')
  await page.keyboard.press('End')
  await client.send('Input.imeSetComposition', { text: 'ni', selectionStart: 2, selectionEnd: 2 })
  const during = await measureEditor(page)
  expect(during.text).toBe('开头：ni')
  const stored = JSON.stringify(await readProjects(page))
  expect(stored).not.toContain('ni')
  await client.send('Input.imeSetComposition', { text: '你', selectionStart: 1, selectionEnd: 1 })
  await client.send('Input.insertText', { text: '你' })
  expect((await measureEditor(page)).text).toBe('开头：你')

  // 段落名称输入框：组合输入过程中按回车不应应用名称
  const nameInput = page.locator('input[aria-label="段落名称"]')
  await nameInput.click()
  await nameInput.fill('')
  await client.send('Input.imeSetComposition', { text: 'tie', selectionStart: 3, selectionEnd: 3 })
  await page.keyboard.press('Enter')
  const mid = await readProjects(page)
  expect(mid.story[0].passage[0].name).toBe('start')
  await client.send('Input.insertText', { text: '铁' })
  await expect(nameInput).toHaveValue('铁')
  await page.keyboard.press('Enter')
  // 起始段落被其它段落链接：编辑器先给出链接更新预览，确认后才改名
  await page.waitForSelector('dialog[open]')
  await page.click('dialog[open] button:has-text("改名并更新链接")')
  expect(await waitForProjectText(page, '"name":"铁"')).toBe(true)
})

for (const [val, name] of FORMATS) {
  test(`故事格式 ${name} 可以本地加载并运行`, async ({ page }) => {
    const errors = collectErrors(page)
    await openApp(page)
    await createStory(page, name)
    await openStory(page, name)
    await page.click('a[href$="/global"] button')
    await page.waitForSelector('select')
    await page.locator('select').first().selectOption(val)
    await page.click('header button[aria-label="返回"]')
    await page.click('button[aria-label="运行"]')
    await page.waitForSelector('iframe#storyWindow')
    await expect(page.frameLocator('#storyWindow').locator('body')).toContainText('起始段落', { timeout: 30000 })
    expect(errors).toEqual([])
  })
}
