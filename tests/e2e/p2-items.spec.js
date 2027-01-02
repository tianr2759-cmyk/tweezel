// P2 验收：物品及装备数据库、数据结构配置与代码生成。运行：npm run test:e2e
const { test, expect } = require('@playwright/test')
const { openApp, createStory, openStory, readProjects, waitForProjectText, collectErrors, downloadText } = require('./helpers')

const PICKER = 'dialog[open]:not([id])'
const EXPORT = 'dialog#world-item-export[open]'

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

function overflow(page) {
  return page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
}

test('物品：资料、相关代码模板与关联段落', async ({ page }) => {
  const errors = collectErrors(page)
  await openApp(page)
  await createStory(page, '物品')
  await openStory(page, '物品')
  await openWorld(page)

  await addEntity(page, '物品', '铁剑')
  await page.fill('#world-field-key', 'iron_sword')
  await page.fill('#world-field-description', '一把旧铁剑')
  await page.fill('#world-field-category', '武器')
  await page.fill('#world-field-price', '120')
  await page.fill('#world-field-weight', '3.5')
  await page.fill('#world-field-rarity', '普通')

  await page.click('button:has-text("添加模板")')
  await page.fill('input[aria-label="模板名称"]', '获得')
  await page.fill('textarea[aria-label="代码"]', '<<addItem "iron_sword" 1>>')

  await page.click('button:has-text("选择段落")')
  await page.waitForSelector(PICKER)
  await page.click(`${PICKER} label:has-text("about") input[type=checkbox]`)
  await page.click(`${PICKER} button:has-text("完成")`)
  await page.waitForSelector(PICKER, { state: 'hidden' })

  expect(await waitForProjectText(page, 'iron_sword')).toBe(true)
  const saved = await readProjects(page)
  const world = saved.story[0].world
  expect(world.items).toHaveLength(1)
  expect(world.items[0]).toMatchObject({
    name: '铁剑',
    key: 'iron_sword',
    description: '一把旧铁剑',
    category: '武器',
    price: '120',
    weight: '3.5',
    rarity: '普通',
    passages: ['2'],
    templates: [{ name: '获得', code: '<<addItem "iron_sword" 1>>' }]
  })
  expect(await overflow(page)).toBeLessThanOrEqual(0)
  expect(errors).toEqual([])
})

test('物品：数据结构配置与代码生成，生成的代码不写入工程', async ({ page }) => {
  const errors = collectErrors(page)
  await openApp(page)
  await createStory(page, '物品导出')
  await openStory(page, '物品导出')
  await openWorld(page)

  await addEntity(page, '物品', '铁剑')
  await page.fill('#world-field-key', 'iron_sword')
  await page.fill('#world-field-category', '武器')
  await page.fill('#world-field-price', '120')
  await page.fill('#world-field-weight', '3.5')

  // 配置数据结构：新增自定义属性，并取消导出重量
  await page.click('button:has-text("数据结构与导出")')
  await page.waitForSelector(EXPORT)
  await page.click(`${EXPORT} button:has-text("添加属性")`)
  await page.fill(`${EXPORT} input[aria-label="字段名"]`, 'slot')
  await page.fill(`${EXPORT} input[aria-label="显示名称"]`, '装备槽位')
  await page.click(`${EXPORT} label:has-text("重量") input[type=checkbox]`)
  await page.click(`${EXPORT} button:has-text("完成")`)
  await page.waitForSelector('dialog#world-item-export', { state: 'hidden' })

  // 回到物品详情填写自定义属性
  await page.fill('#world-attr-slot', 'weapon')

  // 生成代码
  await page.click('button:has-text("数据结构与导出")')
  await page.waitForSelector(EXPORT)
  await page.click(`${EXPORT} button:has-text("JSON")`)
  const json = await page.inputValue(`${EXPORT} textarea[aria-label="生成的代码"]`)
  const data = JSON.parse(json)
  expect(data.iron_sword).toEqual({ name: '铁剑', category: '武器', price: '120', slot: 'weapon' })
  expect(data.iron_sword.weight).toBeUndefined()

  const { name, text } = await downloadText(page, `${EXPORT} button:has-text("下载")`)
  expect(name).toMatch(/\.json$/)
  expect(JSON.parse(text).iron_sword.name).toBe('铁剑')

  await page.click(`${EXPORT} button:has-text("SugarCube 初始化")`)
  const sugarCube = await page.inputValue(`${EXPORT} textarea[aria-label="生成的代码"]`)
  expect(sugarCube.startsWith('<<set $items to {')).toBe(true)
  expect(sugarCube.trimEnd().endsWith('}>>')).toBe(true)

  await page.click(`${EXPORT} button:has-text("完成")`)
  await page.waitForSelector('dialog#world-item-export', { state: 'hidden' })

  // 生成的代码没有写入工程
  expect(await waitForProjectText(page, '装备槽位')).toBe(true)
  const saved = await readProjects(page)
  const project = saved.story[0]
  expect(project.world.itemConfig.attributes).toEqual([{ key: 'slot', label: '装备槽位' }])
  expect(project.world.items[0].attrs).toEqual({ slot: 'weapon' })
  expect(project.userScript).not.toContain('iron_sword')
  for (const passage of project.passage) expect(passage.data).not.toContain('iron_sword')
  expect(errors).toEqual([])
})