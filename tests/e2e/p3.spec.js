// P3 验收：剧情段落管理（7.1）。运行：npm run test:e2e
const { test, expect } = require('@playwright/test')
const { APP, openApp, createStory, openStory, openPassage, replaceEditorText, readProjects, waitForProjectText, collectErrors } = require('./helpers')

const CONFIRM = 'dialog[open]:not([id])'
const DIALOG = 'dialog[open]'

function ifidOf(page) {
  return page.url().split('/story/')[1].split('/')[0]
}

const rows = (page) => page.locator('div.overflow-auto > ul > li')
const row = (page, name) => rows(page).filter({ has: page.locator(`span.font-medium:text-is("${name}")`) })

function overflow(page) {
  return page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
}

test('段落管理：标签分组颜色、起始段落、孤立与断链提示、筛选、复制与删除', async ({ page }) => {
  const errors = collectErrors(page)
  await openApp(page)
  await createStory(page, '段落管理')
  await openStory(page, '段落管理')
  const ifid = ifidOf(page)

  await openPassage(page, 'about')
  await replaceEditorText(page, '回到 [[start]]，还有 [[不存在的地方]]。')
  expect(await waitForProjectText(page, '不存在的地方')).toBe(true)

  await page.goto(`${APP}story/${ifid}/passages`)
  await page.waitForSelector('button[role=tab]')

  await expect(row(page, 'start')).toContainText('起始')
  await expect(row(page, 'about')).toContainText('断链')

  // 复制：副本没有任何入站链接，属于孤立段落（只提示，不自动删除）
  await row(page, 'about').locator('[aria-label="更多操作"]').click()
  await row(page, 'about').locator('ul.menu button:has-text("复制")').click()
  await expect(row(page, 'about 副本')).toBeVisible()
  await expect(row(page, 'about 副本')).toContainText('孤立')
  await expect(page.locator('text=孤立段落可能具有合法用途')).toBeVisible()
  await expect(rows(page)).toHaveCount(3)

  // 标签、分组与颜色
  await row(page, 'about').locator('[aria-label="更多操作"]').click()
  await row(page, 'about').locator('ul.menu button:has-text("标签、分组与颜色")').click()
  await page.waitForSelector('dialog#passage-meta-modal[open]')
  await page.fill('dialog#passage-meta-modal input[aria-label="标签"]', '地点')
  await page.fill('dialog#passage-meta-modal input[aria-label="分组"]', '城镇')
  await page.selectOption('dialog#passage-meta-modal select[aria-label="颜色分类"]', 'blue')
  await page.click('dialog#passage-meta-modal button:has-text("关闭")')
  await page.waitForSelector('dialog#passage-meta-modal', { state: 'hidden' })
  await expect(row(page, 'about')).toContainText('城镇')

  // 搜索与筛选
  await page.fill('input[aria-label="搜索名称、标签或分组"]', '城镇')
  await expect(rows(page)).toHaveCount(1)
  await page.fill('input[aria-label="搜索名称、标签或分组"]', '')
  await page.selectOption('#passage-color-filter', 'blue')
  await expect(rows(page)).toHaveCount(1)
  await page.selectOption('#passage-color-filter', '')
  await expect(rows(page)).toHaveCount(3)

  // 设为起始段落
  await row(page, 'about 副本').locator('[aria-label="更多操作"]').click()
  await row(page, 'about 副本').locator('ul.menu button:has-text("设为起始段落")').click()
  await expect(row(page, 'about 副本')).toContainText('起始')

  expect(await waitForProjectText(page, 'about 副本')).toBe(true)
  expect(await waitForProjectText(page, '"startNode":"3"')).toBe(true)
  const saved = await readProjects(page)
  const project = saved.story[0]
  const about = project.passage.find((passage) => passage.name === 'about')
  expect(about.tags).toBe('地点')
  expect(about.group).toBe('城镇')
  expect(about.color).toBe('blue')
  const copy = project.passage.find((passage) => passage.name === 'about 副本')
  expect(copy.group).toBeUndefined()
  expect(project.startNode).toBe(copy.pid)

  // 删除（带确认）
  await row(page, 'about 副本').locator('[aria-label="更多操作"]').click()
  await row(page, 'about 副本').locator('ul.menu button:has-text("删除")').click()
  await page.click(`${CONFIRM} button.btn-error`)
  await expect(row(page, 'about 副本')).toHaveCount(0)

  expect(await overflow(page)).toBeLessThanOrEqual(0)
  expect(errors).toEqual([])
})

test('段落管理：重命名预览与链接更新、关系图点击跳转', async ({ page }) => {
  const errors = collectErrors(page)
  await openApp(page)
  await createStory(page, '重命名')
  await openStory(page, '重命名')
  const ifid = ifidOf(page)

  await openPassage(page, 'about')
  await replaceEditorText(page, '去 [[start]]，也可以 [[回到起点|start]]，还有 [[start][$x = 1]] 与 <<link "去起点" $t>>。')
  expect(await waitForProjectText(page, '回到起点')).toBe(true)

  await page.goto(`${APP}story/${ifid}/passages`)
  await page.waitForSelector('button[role=tab]')

  await row(page, 'start').locator('[aria-label="更多操作"]').click()
  await row(page, 'start').locator('ul.menu button:has-text("重命名")').click()
  await page.waitForSelector(DIALOG)
  await page.fill(`${DIALOG} input[aria-label="新的段落名称"]`, '起点')
  // 设值器形式与宏生成的链接不会被改写
  await expect(page.locator(DIALOG)).toContainText('将更新 2 处静态链接')
  await page.click(`${DIALOG} button:has-text("改名并更新链接")`)
  await page.waitForSelector(DIALOG, { state: 'hidden' })

  expect(await waitForProjectText(page, '[[起点]]')).toBe(true)
  const saved = await readProjects(page)
  const project = saved.story[0]
  const about = project.passage.find((passage) => passage.name === 'about')
  expect(about.data).toBe('去 [[起点]]，也可以 [[回到起点|起点]]，还有 [[start][$x = 1]] 与 <<link "去起点" $t>>。')
  expect(project.passage.some((passage) => passage.name === '起点')).toBe(true)
  await expect(row(page, '起点')).toBeVisible()

  // 关系图：点击节点跳到对应段落
  await page.click('button[role=tab]:has-text("关系图")')
  await page.waitForSelector('svg[role=application]')
  await expect(page.locator('svg[role=application] g.cursor-pointer')).toHaveCount(2)
  await page.locator('svg[role=application] g.cursor-pointer', { hasText: 'about' }).click()
  await page.waitForSelector('.cm-content')
  expect(page.url()).toContain('/edit/2')

  expect(errors).toEqual([])
})