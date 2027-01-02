// P2 验收：时间与世界状态管理器。运行：npm run test:e2e
const { test, expect } = require('@playwright/test')
const { openApp, createStory, openStory, readProjects, waitForProjectText, collectErrors, downloadText } = require('./helpers')

const PICKER = 'dialog[open]:not([id])'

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

function overflow(page) {
  return page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
}

test('时间与世界：时间设置、NPC 日程与营业时间、世界状态、势力关系', async ({ page }) => {
  const errors = collectErrors(page)
  await openApp(page)
  await createStory(page, '时间世界')
  await openStory(page, '时间世界')
  await openWorld(page)

  await addEntity(page, '人物', '铁匠')
  await backToList(page)

  await addEntity(page, '世界状态', '桥梁状态')
  await page.fill('#world-field-variable', '$bridge')
  await page.fill('#world-field-initial', '完好')
  await backToList(page)

  await addEntity(page, '势力', '领主')
  await backToList(page)
  await addEntity(page, '势力', '商会')
  await page.click('button:has-text("添加关系")')
  await page.selectOption('select[aria-label="对方势力"]', { label: '领主' })
  await page.fill('input[aria-label="关系或态度"]', '敌对')
  await backToList(page)

  await page.click('button[role=tab]:has-text("时间与世界")')
  await page.fill('input[aria-label="对应变量或表达式"]', '$time')
  await page.fill('input[aria-label="记录方式"]', '天数 + 小时')
  await page.fill('input[aria-label="开局时间"]', '第 1 天 8 点')
  const npcSection = page.locator('section', { hasText: 'NPC 日程与营业时间' })
  await npcSection.locator('input').first().fill('9:00-18:00')
  await npcSection.locator('textarea').first().fill('上午在铁匠铺，下午去集市')

  expect(await waitForProjectText(page, '9:00-18:00')).toBe(true)
  const saved = await readProjects(page)
  const world = saved.story[0].world
  expect(world.time).toMatchObject({ variable: '$time', format: '天数 + 小时', start: '第 1 天 8 点' })
  expect(world.npcs[0]).toMatchObject({ name: '铁匠', businessHours: '9:00-18:00', schedule: '上午在铁匠铺，下午去集市' })
  expect(world.worldStates[0]).toMatchObject({ name: '桥梁状态', variable: '$bridge', initial: '完好' })
  const lord = world.factions.find((item) => item.name === '领主')
  const guild = world.factions.find((item) => item.name === '商会')
  expect(guild.relations).toEqual([{ toId: lord.id, standing: '敌对', note: '' }])
  expect(await overflow(page)).toBeLessThanOrEqual(0)
  expect(errors).toEqual([])
})

test('事件资料与条件模板：条件、前置事件、影响与代码生成', async ({ page }) => {
  const errors = collectErrors(page)
  await openApp(page)
  await createStory(page, '事件')
  await openStory(page, '事件')
  await openWorld(page)

  await addEntity(page, '事件', '前情')
  await backToList(page)

  await addEntity(page, '事件', '丰收节')
  await page.selectOption('#world-field-kind', 'festival')
  await page.fill('#world-field-trigger', '玩家进入集市')
  await page.fill('#world-field-timeCondition', '第 3 天上午')
  await page.fill('#world-field-locationCondition', '集市')
  await page.fill('#world-field-npcCondition', '村长在场')
  await page.fill('#world-field-effects', '物价下降')

  await page.click('div.form-control:has-text("前置事件") button')
  await page.waitForSelector(PICKER)
  await page.click(`${PICKER} label:has-text("前情") input[type=checkbox]`)
  await page.click(`${PICKER} button:has-text("完成")`)
  await page.waitForSelector(PICKER, { state: 'hidden' })

  await page.click('button:has-text("选择段落")')
  await page.waitForSelector(PICKER)
  await page.click(`${PICKER} label:has-text("about") input[type=checkbox]`)
  await page.click(`${PICKER} button:has-text("完成")`)
  await page.waitForSelector(PICKER, { state: 'hidden' })

  // 条件与事件模板：生成后只用于复制或下载
  await page.click('button:has-text("添加模板")')
  await page.fill('input[aria-label="模板名称"]', '时间条件')
  await page.fill('textarea[aria-label="模板代码"]', '<<if $day is #{time}>>#{effects}<</if>>')
  await page.click('button:has-text("生成")')
  const output = await page.inputValue('textarea[aria-label="生成的代码"]')
  expect(output).toBe('<<if $day is 第 3 天上午>>物价下降<</if>>')
  const { name, text } = await downloadText(page, 'button:has-text("下载")')
  expect(name).toMatch(/\.txt$/)
  expect(text).toContain('第 3 天上午')

  expect(await waitForProjectText(page, '丰收节')).toBe(true)
  const saved = await readProjects(page)
  const project = saved.story[0]
  const world = project.world
  const harvest = world.events.find((item) => item.name === '丰收节')
  const prelude = world.events.find((item) => item.name === '前情')
  expect(harvest).toMatchObject({
    kind: 'festival',
    trigger: '玩家进入集市',
    timeCondition: '第 3 天上午',
    locationCondition: '集市',
    npcCondition: '村长在场',
    effects: '物价下降',
    prerequisiteIds: [prelude.id],
    passages: ['2']
  })
  expect(world.eventTemplates).toEqual([{ name: '时间条件', code: '<<if $day is #{time}>>#{effects}<</if>>' }])
  // 生成的代码没有写入工程
  expect(project.userScript).not.toContain('第 3 天上午')
  for (const passage of project.passage) expect(passage.data).not.toContain('第 3 天上午')
  expect(await overflow(page)).toBeLessThanOrEqual(0)
  expect(errors).toEqual([])
})