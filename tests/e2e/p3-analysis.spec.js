// P3 验收：全局变量与宏分析（7.4）。运行：npm run test:e2e
const { test, expect } = require('@playwright/test')
const { APP, openApp, createStory, openStory, openPassage, replaceEditorText, waitForProjectText, collectErrors } = require('./helpers')

function ifidOf(page) {
  return page.url().split('/story/')[1].split('/')[0]
}

test('变量与宏分析：读写位置、疑似未初始化、重复检定编号与无法识别的宏', async ({ page }) => {
  const errors = collectErrors(page)
  await openApp(page)
  await createStory(page, '变量分析')
  await openStory(page, '变量分析')
  const ifid = ifidOf(page)

  await openPassage(page, 'start')
  await replaceEditorText(page, [
    '<<set $strength to 8>>',
    '<<if $strength gte 5>>解锁高级训练。<</if>>',
    '<<set $gold to $gold + 5>>',
    '<<run $counter++>>',
    '<<check "感知" 9 "forge_01">>发现暗门。<</check>>',
    '<<check "学识" 9 "forge_01">>认出标志。<</check>>',
    '<<mysteryMacro>>',
    '你有 $gold 枚金币，$unknown 在这里。'
  ].join('\n'))
  expect(await waitForProjectText(page, 'mysteryMacro')).toBe(true)

  // 新建 StoryInit 段落：这里的写入算初始化
  await page.goto(`${APP}story/${ifid}`)
  await page.waitForSelector('a[href*="/edit/"]')
  await page.click('button[aria-label="添加段落"]')
  await page.fill('dialog#create-modal input', 'StoryInit')
  await page.click('dialog#create-modal .btn-success')
  await page.waitForSelector('a[href*="/edit/"]:has-text("StoryInit")')
  await openPassage(page, 'StoryInit')
  await replaceEditorText(page, '<<set $player to { knowledge: 3 }>>')
  expect(await waitForProjectText(page, '$player')).toBe(true)

  await page.goto(`${APP}story/${ifid}/passages`)
  await page.waitForSelector('button[role=tab]')
  await page.click('button[role=tab]:has-text("变量与宏")')

  // 概览与三类问题
  await expect(page.locator('text=疑似未初始化 1 个')).toBeVisible()
  await expect(page.locator('text=重复检定编号 1 个')).toBeVisible()
  await expect(page.locator('text=无法识别的宏 1 个')).toBeVisible()
  await expect(page.locator('li.badge-warning', { hasText: '$unknown' })).toBeVisible()
  await expect(page.locator('text=forge_01').first()).toBeVisible()
  await expect(page.locator('section', { hasText: '无法识别的宏' })).toContainText('mysteryMacro')
  await expect(page.locator('text=局限：只做静态字符串分析')).toBeVisible()

  // 展开变量：初始化位置在 StoryInit
  await page.click('button:has-text("$player")')
  await expect(page.locator('button:has-text("StoryInit · 1")')).toBeVisible()

  // 展开变量：修改与读取位置，点击后跳到编辑器并选中
  await page.click('button:has-text("$strength")')
  await expect(page.locator('button:has-text("start · 1")')).toBeVisible()
  await page.locator('button:has-text("start · 2")').first().click()
  await page.waitForSelector('.cm-content')
  const selected = await page.evaluate(() => window.getSelection().toString())
  expect(selected).toContain('$strength')

  expect(errors).toEqual([])
})