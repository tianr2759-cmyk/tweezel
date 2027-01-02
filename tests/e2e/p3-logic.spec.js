// P3 验收：剧情内部逻辑可视化（7.2）。运行：npm run test:e2e
const { test, expect } = require('@playwright/test')
const { openApp, createStory, openStory, openPassage, replaceEditorText, waitForProjectText, collectErrors } = require('./helpers')

const MODAL = '#additional-modal'

test('段落内部逻辑视图：结构、分析限制与源代码定位', async ({ page }) => {
  const errors = collectErrors(page)
  await openApp(page)
  await createStory(page, '逻辑')
  await openStory(page, '逻辑')
  await openPassage(page, 'start')
  await replaceEditorText(page, [
    '进入铁匠铺。',
    '<<if $smith is present and $sword gte 5>>',
    '解锁高级训练。',
    '<<elseif $smith is present>>',
    '普通交谈。',
    '<<else>>',
    '等待或离开。',
    '<</if>>',
    '<<check "感知" 9 "forge_01">>发现暗门。<<failure>>什么也没有。<</check>>',
    '[[去集市]]',
    '<<script>>window.x = 1<</script>>',
    '<<myMacro "a">>'
  ].join('\n'))
  expect(await waitForProjectText(page, 'forge_01')).toBe(true)

  await page.click('header button[aria-label="逻辑"]')
  await page.waitForSelector(`${MODAL}[open]`)

  // 结构：条件、分支、检定、选项、组合条件
  await expect(page.locator(MODAL)).toContainText('如果')
  await expect(page.locator(MODAL)).toContainText('否则如果')
  await expect(page.locator(MODAL)).toContainText('否则')
  await expect(page.locator(MODAL)).toContainText('且')
  await expect(page.locator(MODAL)).toContainText('检定 <<check>>')
  await expect(page.locator(MODAL)).toContainText('成功')
  await expect(page.locator(MODAL)).toContainText('失败')
  await expect(page.locator(MODAL)).toContainText('选项')

  // 分析限制：JavaScript 与无法识别的宏按原始代码显示
  await expect(page.locator(MODAL)).toContainText('JavaScript（未分析）')
  await expect(page.locator(MODAL)).toContainText('无法识别的宏')
  await expect(page.locator(MODAL)).toContainText('有 2 处无法分析')

  // 源代码定位：点击一行后编辑器选中对应的正文
  await page.click(`${MODAL} button:has-text("解锁高级训练")`)
  await page.waitForSelector(`${MODAL}:not([open])`, { state: 'attached' })
  const selected = await page.evaluate(() => window.getSelection().toString())
  expect(selected).toContain('解锁高级训练')

  expect(errors).toEqual([])
})