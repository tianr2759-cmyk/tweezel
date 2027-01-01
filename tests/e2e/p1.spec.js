// P1 验收：快捷输入工具栏、剧情/代码模式、检定生成器、组件模板。运行：npm run test:e2e
const { test, expect } = require('@playwright/test')
const { openApp, createStory, openStory, openPassage, replaceEditorText, collectErrors } = require('./helpers')

const tool = (page, label) => page.locator('[role=toolbar] button[aria-label="' + label + '"]')
const panel = (page) => page.locator('section[aria-label]')

// 编辑器文档的纯文本（按行拼接）
function docText(page) {
  return page.evaluate(() => Array.from(document.querySelectorAll('.cm-line')).map((line) => line.textContent).join('\n'))
}

async function openEditor(page, title, text) {
  await openApp(page)
  await createStory(page, title)
  await openStory(page, title)
  await openPassage(page, 'start')
  await replaceEditorText(page, text)
}

test('工具栏：链接面板插入剧情链接，编辑器保持焦点，可一步撤销', async ({ page }) => {
  await openEditor(page, '链接', '前往')
  await tool(page, '链接').click()
  await panel(page).locator('button:text-is("about")').click()
  expect(await docText(page)).toBe('前往[[about]]')
  expect(await page.evaluate(() => document.activeElement.classList.contains('cm-content'))).toBe(true)
  await tool(page, '撤销').click()
  expect(await docText(page)).toBe('前往')
  await tool(page, '重做').click()
  expect(await docText(page)).toBe('前往[[about]]')
})

test('工具栏：带显示文本的链接会留下占位符', async ({ page }) => {
  await openEditor(page, '链接文本', '')
  await tool(page, '链接').click()
  await panel(page).locator('label:has-text("带显示文本") input').check()
  await panel(page).locator('button:text-is("about")').click()
  expect(await docText(page)).toBe('[[显示文本|about]]')
  await page.keyboard.insertText('关于')
  expect(await docText(page)).toBe('[[关于|about]]')
})

test('条件：包裹选中的文本，占位符被选中，包裹可一步撤销', async ({ page }) => {
  await openEditor(page, '条件', '正文内容')
  await page.keyboard.press('Control+A')
  await tool(page, '条件').click()
  await panel(page).locator('button', { has: page.locator('span:text-is("如果")') }).click()
  expect(await docText(page)).toBe('<<if $condition>>\n正文内容\n<</if>>')
  await tool(page, '撤销').click()
  expect(await docText(page)).toBe('正文内容')
  await tool(page, '重做').click()
  expect(await docText(page)).toBe('<<if $condition>>\n正文内容\n<</if>>')
  // 占位符处于选中状态，直接输入即可替换
  await page.keyboard.insertText('$ready')
  expect(await docText(page)).toBe('<<if $ready>>\n正文内容\n<</if>>')
})

test('宏：多个占位符，可用"下一个"依次填写', async ({ page }) => {
  await openEditor(page, '宏', '')
  await tool(page, '宏').click()
  await panel(page).locator('button:has-text("设置变量")').click()
  expect(await docText(page)).toBe('<<set $variable to 值>>')
  await page.keyboard.insertText('$gold')
  expect(await docText(page)).toBe('<<set $gold to 值>>')
  await tool(page, '下一个').click()
  await page.keyboard.insertText('5')
  expect(await docText(page)).toBe('<<set $gold to 5>>')
})

test('变量面板：列出工程里的变量并插入', async ({ page }) => {
  await openEditor(page, '变量', '<<set $gold to 5>>\n<<set _tmp to 1>>')
  await tool(page, '变量').click()
  await panel(page).locator('button:text-is("$gold")').click()
  expect(await docText(page)).toBe('<<set $gold to 5>>\n<<set _tmp to 1>>$gold')
  await tool(page, '变量').click()
  await panel(page).locator('button:text-is("_tmp")').click()
  expect(await docText(page)).toBe('<<set $gold to 5>>\n<<set _tmp to 1>>$gold_tmp')
})

test('组合输入进行中点击工具栏不会执行动作', async ({ page, context }) => {
  await openEditor(page, '组合', '开头')
  const client = await context.newCDPSession(page)
  await page.click('.cm-content')
  await page.keyboard.press('End')
  await client.send('Input.imeSetComposition', { text: 'ni', selectionStart: 2, selectionEnd: 2 })
  await tool(page, '撤销').click()
  await client.send('Input.insertText', { text: '你' })
  // 如果撤销被执行，文档会变成空
  expect(await docText(page)).toBe('开头你')
})

test('检定生成器：三层嵌套、重复编号检测、未定义宏提示', async ({ page }) => {
  await openEditor(page, '检定', '')
  await tool(page, '检定').click()
  const nodes = panel(page).locator('div.border.border-base-300')
  const fillNode = async (node, attr, difficulty, id, success, failure) => {
    const inputs = node.locator('input[type=text]')
    await inputs.nth(0).fill(attr)
    await inputs.nth(1).fill(difficulty)
    await inputs.nth(2).fill(id)
    const areas = node.locator('textarea')
    await areas.nth(0).fill(success)
    await areas.nth(1).fill(failure)
  }
  await fillNode(nodes.nth(0), '感知', '9', 'a', '外层成功', '外层失败')
  await nodes.nth(0).locator('button:has-text("添加子检定")').nth(0).click()
  await fillNode(nodes.nth(1), '学识', '10', 'b', '中层成功', '中层失败')
  await nodes.nth(1).locator('button:has-text("添加子检定")').nth(0).click()
  await fillNode(nodes.nth(2), '力量', '11', 'c', '内层成功', '内层失败')

  const expected = [
    '<<check "感知" 9 "a">>',
    '  外层成功',
    '  <<check "学识" 10 "b">>',
    '    中层成功',
    '    <<check "力量" 11 "c">>',
    '      内层成功',
    '    <<failure>>',
    '      内层失败',
    '    <</check>>',
    '  <<failure>>',
    '    中层失败',
    '  <</check>>',
    '<<failure>>',
    '  外层失败',
    '<</check>>'
  ].join('\n')
  expect(await panel(page).locator('pre').innerText()).toBe(expected)
  await expect(panel(page).locator('p:has-text("没有找到宏 check 的定义")')).toBeVisible()
  await expect(panel(page).locator('p:has-text("模板假设")')).toBeVisible()

  // 重复编号：把内层编号改成与外层相同
  await nodes.nth(2).locator('input[type=text]').nth(2).fill('a')
  await expect(panel(page).locator('p:has-text("编号重复：a")')).toBeVisible()
  await expect(panel(page).locator('button:text-is("插入")')).toBeDisabled()
  await nodes.nth(2).locator('input[type=text]').nth(2).fill('c')
  await panel(page).locator('button:text-is("插入")').click()
  expect(await docText(page)).toBe(expected)
})

test('检定生成器：复合检定 OR 与文档示例一致', async ({ page }) => {
  await openEditor(page, '复合', '')
  await tool(page, '检定').click()
  await panel(page).locator('button:has-text("复合检定")').click()
  const nodes = panel(page).locator('div.border.border-base-300')
  const inputs = nodes.nth(0).locator('input[type=text]')
  await inputs.nth(0).fill('感知')
  await inputs.nth(1).fill('11')
  await inputs.nth(2).fill('symbol_perception')
  await panel(page).locator('button:text-is("添加检定")').click()
  const second = nodes.nth(1).locator('input[type=text]')
  await second.nth(0).fill('学识')
  await second.nth(1).fill('9')
  await second.nth(2).fill('symbol_knowledge')
  const areas = panel(page).locator('textarea')
  await areas.nth(0).fill('你辨认出了科研舰的名称。')
  await areas.nth(1).fill('你无法辨认这个标志。')
  const expected = [
    '<<check "感知" 11 "symbol_perception">><</check>>',
    '<<check "学识" 9 "symbol_knowledge">><</check>>',
    '<<if $checks.symbol_perception.success or $checks.symbol_knowledge.success>>',
    '  你辨认出了科研舰的名称。',
    '<<else>>',
    '  你无法辨认这个标志。',
    '<</if>>'
  ].join('\n')
  expect(await panel(page).locator('pre').innerText()).toBe(expected)
  await panel(page).locator('button:text-is("插入")').click()
  expect(await docText(page)).toBe(expected)
})

test('检定生成器：工程里已定义宏时给出已核对的提示', async ({ page }) => {
  await openEditor(page, '已定义', '')
  await page.click('header button[aria-label="返回"]')
  await page.click('a[href$="/global"] button')
  await page.click('.tab:has-text("Javascript")')
  await page.click('.cm-content')
  await page.keyboard.press('Control+A')
  await page.keyboard.insertText("Macro.add('check', { handler: function () {} })")
  await page.click('header button[aria-label="返回"]')
  await openPassage(page, 'start')
  await tool(page, '检定').click()
  await expect(panel(page).locator('p:has-text("找到了宏 check 的定义")')).toBeVisible()
})

test('组件模板：示例模板填写参数后插入，并提示宏未定义', async ({ page }) => {
  await openEditor(page, '模板', '')
  await tool(page, '模板').click()
  await panel(page).locator('button:has-text("获取物品")').click()
  await panel(page).locator('label:has-text("物品ID") input').fill('iron_sword')
  await panel(page).locator('label:has-text("数量") input').fill('2')
  await expect(panel(page).locator('p:has-text("没有找到宏 addItem 的定义")')).toBeVisible()
  await panel(page).locator('button:text-is("插入")').click()
  expect(await docText(page)).toBe('<<addItem "iron_sword" 2>>')
})

test('设置：自定义模板与自定义按钮，工具栏配置可调整并持久化', async ({ page }) => {
  await openEditor(page, '自定义', '')
  await page.click('header button[aria-label="标签"]')
  await page.click('#additional-modal .tab:has-text("显示")')
  const modal = page.locator('#additional-modal')
  // 自定义按钮
  await modal.locator('input[aria-label="按钮名称"]').fill('时间')
  await modal.locator('textarea[aria-label="代码模板"]').first().fill('<<advanceTime #{分钟:30}>>')
  await modal.locator('button:has-text("添加按钮")').click()
  // 自定义模板
  await modal.locator('input[aria-label="模板名称"]').fill('我的模板')
  await modal.locator('textarea[aria-label="代码模板"]').nth(1).fill('<<myMacro "#{参数}">>')
  await modal.locator('button:has-text("添加模板")').click()
  // 隐藏"搜索"，把"撤销"上移
  await modal.locator('input[aria-label="搜索"]').uncheck()
  await modal.locator('button[aria-label="上移"]').nth(6).click()
  await page.keyboard.press('Escape')

  const labels = await page.locator('[role=toolbar] button').allInnerTexts()
  expect(labels).toContain('时间')
  expect(labels).not.toContain('搜索')
  expect(labels.indexOf('撤销')).toBeLessThan(labels.indexOf('重做'))
  await tool(page, '时间').click()
  expect(await docText(page)).toBe('<<advanceTime 30>>')
  await page.keyboard.press('End')
  await tool(page, '模板').click()
  await panel(page).locator('button:has-text("我的模板")').click()
  await panel(page).locator('label:has-text("参数") input').fill('x')
  await panel(page).locator('button:text-is("插入")').click()
  expect(await docText(page)).toBe('<<advanceTime 30>><<myMacro "x">>')

  await page.reload()
  await page.waitForSelector('[role=toolbar]')
  const after = await page.locator('[role=toolbar] button').allInnerTexts()
  expect(after).toContain('时间')
  expect(after).not.toContain('搜索')
  expect(after.indexOf('撤销')).toBeLessThan(after.indexOf('重做'))
})

test('剧情模式与代码模式：共享同一份源代码，切换不改变内容', async ({ page }) => {
  const errors = collectErrors(page)
  await openEditor(page, '模式', '正文\n<<if $x>>\n条件\n<</if>>\n[[酒馆]]')
  const story = await page.evaluate(() => ({
    lineNumbers: getComputedStyle(document.querySelector('.cm-lineNumbers')).display,
    macro: document.querySelectorAll('.tw-tok-macro').length,
    link: document.querySelectorAll('.tw-tok-link').length,
    foldMarkers: document.querySelectorAll('.cm-foldGutter span[title="Fold line"]').length
  }))
  expect(story.lineNumbers).toBe('none')
  expect(story.macro).toBe(2)
  expect(story.link).toBe(1)
  expect(story.foldMarkers).toBe(1)

  await page.click('header button:has-text("代码模式")')
  const code = await page.evaluate(() => ({
    lineNumbers: getComputedStyle(document.querySelector('.cm-lineNumbers')).display,
    storyTokens: document.querySelectorAll('.tw-tok-macro').length,
    highlighted: document.querySelectorAll('.cm-content span').length
  }))
  expect(code.lineNumbers).not.toBe('none')
  expect(code.storyTokens).toBe(0)
  expect(code.highlighted).toBeGreaterThan(0)
  expect(await docText(page)).toBe('正文\n<<if $x>>\n条件\n<</if>>\n[[酒馆]]')

  await page.click('header button:has-text("剧情模式")')
  expect(await docText(page)).toBe('正文\n<<if $x>>\n条件\n<</if>>\n[[酒馆]]')
  expect(errors).toEqual([])
})

test('剧情模式：可折叠成对的宏块，折叠不改变源代码', async ({ page }) => {
  await openEditor(page, '折叠', '正文\n<<if $x>>\n条件\n<</if>>\n结尾')
  await page.click('.cm-foldGutter span[title="Fold line"]')
  expect(await docText(page)).not.toContain('条件')
  expect(await page.evaluate(() => document.querySelectorAll('.cm-foldPlaceholder').length)).toBe(1)
  await page.click('.cm-foldGutter span[title="Unfold line"]:visible')
  expect(await docText(page)).toBe('正文\n<<if $x>>\n条件\n<</if>>\n结尾')
})

test('搜索：工具栏打开 CodeMirror 的搜索与替换面板', async ({ page }) => {
  await openEditor(page, '搜索', '第一行\n第二行\n第三行')
  await tool(page, '搜索').click()
  await expect(page.locator('.cm-search')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.locator('.cm-search')).toHaveCount(0)
})