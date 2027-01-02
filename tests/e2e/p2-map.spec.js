// P2 验收：地区地图编辑器。运行：npm run test:e2e
const { test, expect } = require('@playwright/test')
const { openApp, createStory, openStory, readProjects, waitForProjectText, collectErrors } = require('./helpers')

const MAP = 'svg[role=application]'
const DIALOG = 'dialog[open]'
const PICKER = 'dialog[open]:not([id])'

async function openWorld(page) {
  await page.click('header a[href$="/world"]')
  await page.waitForSelector('button[role=tab]')
}

async function addLocation(page, name) {
  await page.click('button[role=tab]:has-text("地点")')
  await page.click('button[aria-label="新建"]')
  await page.fill('dialog#world-create-modal input', name)
  await page.click('dialog#world-create-modal .btn-success')
  await page.waitForSelector('#world-field-name')
  await page.click('button:has-text("返回列表")')
  await page.waitForSelector('button[aria-label="新建"]')
}

function overflow(page) {
  return page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
}

test('地区地图：节点、层级、重要标记、关联剧情与新建地点', async ({ page }) => {
  const errors = collectErrors(page)
  await openApp(page)
  await createStory(page, '地图')
  await openStory(page, '地图')
  await openWorld(page)

  await addLocation(page, '黑鸦领')
  await addLocation(page, '中心城镇')
  await addLocation(page, '集市')

  // 层级：中心城镇属于黑鸦领
  await page.click('button:has-text("中心城镇")')
  await page.selectOption('#world-field-parentId', { label: '黑鸦领' })
  await page.click('button:has-text("返回列表")')

  // 重要标记与关联段落：集市
  await page.click('button:has-text("集市")')
  await page.check('label:has-text("重要地点") input[type=checkbox]')
  await page.click('button:has-text("选择段落")')
  await page.waitForSelector(PICKER)
  await page.click(`${PICKER} label:has-text("about") input[type=checkbox]`)
  await page.click(`${PICKER} button:has-text("完成")`)
  await page.waitForSelector(PICKER, { state: 'hidden' })
  await page.click('button:has-text("返回列表")')

  await page.click('button[role=tab]:has-text("地区地图")')
  await page.waitForSelector(MAP)
  await expect(page.locator(`${MAP} g.cursor-move`)).toHaveCount(3)
  await expect(page.locator(`${MAP} line[stroke-dasharray]`)).toHaveCount(1)
  await expect(page.locator(`${MAP} circle`)).toHaveCount(1)
  await expect(page.locator('text=与剧情流程图不是一回事')).toBeVisible()

  // 在地图上新建地点
  await page.fill('input[aria-label="新地点名称"]', '酒馆')
  await page.click('button:has-text("新建地点")')
  await expect(page.locator(`${MAP} g.cursor-move`)).toHaveCount(4)

  expect(await waitForProjectText(page, '酒馆')).toBe(true)
  const saved = await readProjects(page)
  const world = saved.story[0].world
  const inn = world.locations.find((item) => item.name === '酒馆')
  expect(inn.map).toEqual({ x: expect.any(Number), y: expect.any(Number) })
  const market = world.locations.find((item) => item.name === '集市')
  expect(market.important).toBe(true)
  expect(market.passages).toEqual(['2'])
  expect(await overflow(page)).toBeLessThanOrEqual(0)
  expect(errors).toEqual([])
})

test('地区地图：连接相邻地点、缩放、拖动与搜索定位', async ({ page }) => {
  const errors = collectErrors(page)
  await openApp(page)
  await createStory(page, '地图连线')
  await openStory(page, '地图连线')
  await openWorld(page)

  await addLocation(page, '黑鸦领')
  await addLocation(page, '集市')

  await page.click('button[role=tab]:has-text("地区地图")')
  await page.waitForSelector(MAP)
  await page.click('button:has-text("适应全部")')

  // 打开节点面板并发起连接
  await page.locator(`${MAP} g.cursor-move`, { hasText: '黑鸦领' }).click()
  await page.waitForSelector(DIALOG)
  await expect(page.locator(DIALOG)).toContainText('关联剧情段落')
  await page.click(`${DIALOG} button:has-text("连接相邻地点")`)
  await page.waitForSelector(DIALOG, { state: 'hidden' })
  await expect(page.locator('p.text-warning')).toBeVisible()

  await page.locator(`${MAP} g.cursor-move`, { hasText: '集市' }).click()
  await page.waitForSelector(DIALOG)
  await page.selectOption(`${DIALOG} select[aria-label="通道类型"]`, 'indoor')
  await page.fill(`${DIALOG} input[aria-label="旅行时间"]`, '5 分钟')
  await page.fill(`${DIALOG} input[aria-label="通行条件"]`, '需要钥匙')
  await page.click(`${DIALOG} button:has-text("保存")`)
  await page.waitForSelector(DIALOG, { state: 'hidden' })

  expect(await waitForProjectText(page, '需要钥匙')).toBe(true)
  let saved = await readProjects(page)
  let world = saved.story[0].world
  const raven = world.locations.find((item) => item.name === '黑鸦领')
  const market = world.locations.find((item) => item.name === '集市')
  expect(raven.neighbors).toEqual([{ toId: market.id, kind: 'indoor', travelTime: '5 分钟', condition: '需要钥匙', note: '' }])
  expect(market.neighbors).toEqual([{ toId: raven.id, kind: 'indoor', travelTime: '5 分钟', condition: '需要钥匙', note: '' }])
  await expect(page.locator(`${MAP} g.cursor-pointer`)).toHaveCount(1)

  // 缩放
  const before = await page.locator(`${MAP} > g`).getAttribute('transform')
  await page.click('button[aria-label="放大"]')
  const after = await page.locator(`${MAP} > g`).getAttribute('transform')
  expect(after).not.toBe(before)

  // 拖动节点：位置写入工程数据
  await page.click('button:has-text("适应全部")')
  const node = page.locator(`${MAP} g.cursor-move`, { hasText: '黑鸦领' })
  const box = await node.boundingBox()
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width / 2 + 60, box.y + box.height / 2 + 40, { steps: 5 })
  await page.mouse.up()
  expect(await waitForProjectText(page, '"map":{')).toBe(true)
  saved = await readProjects(page)
  world = saved.story[0].world
  expect(world.locations.find((item) => item.name === '黑鸦领').map).toEqual({ x: expect.any(Number), y: expect.any(Number) })

  // 搜索与定位
  await page.fill('input[aria-label="搜索地点"]', '集市')
  await page.click('ul button:has-text("集市")')
  await expect(page.locator(`${MAP} rect.stroke-primary`)).toHaveCount(1)

  expect(await overflow(page)).toBeLessThanOrEqual(0)
  expect(errors).toEqual([])
})