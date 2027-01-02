// P2 验收：世界结构、地点、人物、属性与技能、任务，以及工程资料与剧情的关联。运行：npm run test:e2e
const { test, expect } = require('@playwright/test')
const { APP, openApp, createStory, openStory, openPassage, replaceEditorText, readProjects, waitForProjectText, collectErrors, downloadText } = require('./helpers')

const CONFIRM = 'dialog[open]:not([id])'
const PICKER = 'dialog[open]:not([id])'

function ifidOf(page) {
  return page.url().split('/story/')[1].split('/')[0]
}

async function openWorld(page) {
  await page.click('header a[href$="/world"]')
  await page.waitForSelector('button[role=tab]')
}

async function addEntity(page, tabLabel, name) {
  await page.click(`button[role=tab]:has-text("${tabLabel}")`)
  await page.click('button[aria-label="新建"]')
  await page.fill('dialog#world-create-modal input', name)
  await page.click('dialog#world-create-modal .btn-success')
  await page.waitForSelector('#world-field-name')
}

async function backToList(page) {
  await page.click('button:has-text("返回列表")')
  await page.waitForSelector('button[aria-label="新建"]')
}

async function linkPassage(page, passageName) {
  await page.click('button:has-text("选择段落")')
  await page.waitForSelector(PICKER)
  await page.click(`${PICKER} label:has-text("${passageName}") input[type=checkbox]`)
  await page.click(`${PICKER} button:has-text("完成")`)
  await page.waitForSelector(`${PICKER}`, { state: 'hidden' })
}

function overflow(page) {
  return page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
}

// 静态托管没有单页应用回退时，冷启动的深层链接会返回 404；等 Service Worker 激活后再导航，结果才稳定。
// 开发服务器不注册 Service Worker，这里直接跳过。
async function settleServiceWorker(page) {
  await page.evaluate(async () => {
    if (!('serviceWorker' in navigator)) return
    const registration = await navigator.serviceWorker.getRegistration()
    if (!registration) return
    await navigator.serviceWorker.ready
  })
}

test('世界结构：地点层级、相邻地点、关联段落与持久化', async ({ page }) => {
  const errors = collectErrors(page)
  await openApp(page)
  await settleServiceWorker(page)
  await createStory(page, '世界')
  await openStory(page, '世界')
  await openWorld(page)

  await addEntity(page, '地点', '黑鸦领')
  await page.fill('#world-field-key', 'blackraven')
  await page.fill('#world-field-description', '边境领地')
  await backToList(page)

  await addEntity(page, '地点', '中心城镇')
  await page.selectOption('#world-field-parentId', { label: '黑鸦领' })
  await page.fill('#world-field-description', '绝密地点设定')
  await page.click('button:has-text("添加相邻地点")')
  await page.selectOption('select[aria-label="目标地点"]', { label: '黑鸦领' })
  await page.selectOption('select[aria-label="通道类型"]', 'indoor')
  await page.fill('input[aria-label="旅行时间"]', '30 分钟')
  await linkPassage(page, 'about')
  await expect(page.locator('li', { hasText: 'about' })).toContainText('打开')

  expect(await waitForProjectText(page, '中心城镇')).toBe(true)
  const saved = await readProjects(page)
  const world = saved.story[0].world
  expect(world.version).toBe(1)
  expect(world.locations.map((item) => item.name)).toEqual(['黑鸦领', '中心城镇'])
  const town = world.locations[1]
  expect(town.parentId).toBe(world.locations[0].id)
  expect(town.neighbors[0]).toMatchObject({ toId: world.locations[0].id, kind: 'indoor', travelTime: '30 分钟' })
  expect(town.passages).toEqual(['2'])

  // 重新打开后层级与关联仍在（刷新后仍停在世界页面，数据来自 IndexedDB）
  await page.reload()
  await page.waitForSelector('button[role=tab]')
  await expect(page.locator('button', { hasText: '中心城镇' })).toContainText('黑鸦领')
  expect(await overflow(page)).toBeLessThanOrEqual(0)

  // 删除段落：世界资料里指向它的关联被清理，不再出现失效提示
  await page.goto(`${APP}story/${ifidOf(page)}`)
  await page.waitForSelector('a[href*="/edit/"]')
  const row = page.locator('div.relative.flex.items-center', { has: page.locator('a:has-text("about")') })
  await row.locator('[aria-label="更多操作"]').click()
  await row.locator('button:has-text("删除")').click()
  await page.click(`${CONFIRM} button.btn-error`)
  expect(await waitForProjectText(page, '"passages":[]')).toBe(true)
  await openWorld(page)
  await expect(page.locator('[role=alert]')).toHaveCount(0)
  await page.click('button:has-text("中心城镇")')
  await expect(page.locator('p', { hasText: '已关联 0 个段落' })).toBeVisible()

  // 导出的游戏不包含世界资料
  await page.goto(`${APP}story/${ifidOf(page)}`)
  await page.waitForSelector('button[aria-label="导出"]')
  const { text } = await downloadText(page, 'button[aria-label="导出"]')
  expect(text).not.toContain('绝密地点设定')
  expect(text).not.toContain('blackraven')
  expect(errors).toEqual([])
})

test('人物、属性与技能、任务、按段落反查与引用分析', async ({ page }) => {
  const errors = collectErrors(page)
  await openApp(page)
  await settleServiceWorker(page)
  await createStory(page, '资料')
  await openStory(page, '资料')
  const ifid = ifidOf(page)

  // 先让一个段落使用学识变量，供引用分析识别
  await openPassage(page, 'about')
  await replaceEditorText(page, '<<if $player.knowledge gte 5>>你认出了标志。<</if>>')
  expect(await waitForProjectText(page, '$player.knowledge')).toBe(true)

  await page.goto(`${APP}story/${ifid}/world`)
  await page.waitForSelector('button[role=tab]')

  await addEntity(page, '属性与技能', '学识')
  await page.fill('#world-field-variable', '$player.knowledge')
  await expect(page.locator('section', { hasText: '引用分析' })).toContainText('about')
  await backToList(page)

  await addEntity(page, '人物', '铁匠')
  await page.fill('#world-field-role', '铁匠铺老板')
  await page.fill('#world-field-background', '绝密人物背景')
  await linkPassage(page, 'about')
  await backToList(page)

  await addEntity(page, '任务', '失踪的商队')
  await page.selectOption('#world-field-type', 'main')
  await page.click('button:has-text("添加阶段")')
  await page.fill('input[aria-label="阶段名称"]', '前往森林调查')
  await page.fill('textarea[aria-label="进入条件"]', '向村民了解情况')
  await page.fill('textarea[aria-label="完成方式（每行一种）"]', '与强盗交涉\n击败强盗')
  await linkPassage(page, 'about')
  await backToList(page)

  expect(await waitForProjectText(page, '失踪的商队')).toBe(true)
  const saved = await readProjects(page)
  const world = saved.story[0].world
  expect(world.attributes[0]).toMatchObject({ name: '学识', kind: 'attribute', variable: '$player.knowledge' })
  expect(world.npcs[0]).toMatchObject({ name: '铁匠', role: '铁匠铺老板', background: '绝密人物背景', passages: ['2'] })
  expect(world.quests[0].type).toBe('main')
  expect(world.quests[0].stages[0]).toMatchObject({ name: '前往森林调查', conditions: '向村民了解情况', solutions: ['与强盗交涉', '击败强盗'] })

  // 按段落反查：一个段落关联了哪些资料
  await page.click('button[role=tab]:has-text("段落")')
  await expect(page.locator('li', { hasText: 'about' })).toContainText('铁匠')
  await expect(page.locator('li', { hasText: 'about' })).toContainText('失踪的商队')
  await page.click('button.badge:has-text("铁匠")')
  await expect(page.locator('#world-field-name')).toHaveValue('铁匠')

  expect(await overflow(page)).toBeLessThanOrEqual(0)

  // 导出的游戏不包含世界资料
  await page.goto(`${APP}story/${ifid}`)
  await page.waitForSelector('button[aria-label="导出"]')
  const { text } = await downloadText(page, 'button[aria-label="导出"]')
  expect(text).not.toContain('绝密人物背景')
  expect(text).toContain('你认出了标志')
  expect(errors).toEqual([])
})