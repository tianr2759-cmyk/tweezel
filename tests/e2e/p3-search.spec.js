// P3 验收：全局搜索与替换（7.3）。运行：npm run test:e2e
const { test, expect } = require('@playwright/test')
const { APP, openApp, createStory, openStory, openPassage, replaceEditorText, readProjects, waitForProjectText, collectErrors } = require('./helpers')

const SEARCH_INPUT = 'input[aria-label="搜索标题、正文、变量、宏、检定编号、标签、链接或资料"]'
const RESULTS = 'div.overflow-auto > ul > li button'

function ifidOf(page) {
  return page.url().split('/story/')[1].split('/')[0]
}

function safetySnapshots(page) {
  return page.evaluate(() => new Promise((resolve, reject) => {
    const request = indexedDB.open('tweezel')
    request.onerror = () => reject(request.error)
    request.onsuccess = () => {
      const db = request.result
      const all = db.transaction('snapshots', 'readonly').objectStore('snapshots').getAll()
      all.onerror = () => reject(all.error)
      all.onsuccess = () => {
        db.close()
        resolve(all.result.filter((item) => item.type === 'safety').map((item) => item.label))
      }
    }
  }))
}

async function openSearch(page, ifid, keyword) {
  await page.goto(`${APP}story/${ifid}/passages`)
  await page.waitForSelector('button[role=tab]')
  await page.click('button[role=tab]:has-text("搜索与替换")')
  await page.fill(SEARCH_INPUT, keyword)
  await page.getByRole('button', { name: '搜索', exact: true }).click()
}

test('全局搜索与替换：搜索、跳转、预览、批量选择与执行前保护版本', async ({ page }) => {
  const errors = collectErrors(page)
  await openApp(page)
  await createStory(page, '搜索')
  await openStory(page, '搜索')
  const ifid = ifidOf(page)

  await openPassage(page, 'about')
  await replaceEditorText(page, '铁匠在铺子里。<<if $smith>>铁匠在。<</if>><<set $who to "铁匠">><<check "感知" 9 "forge_01">>发现暗门。<</check>>')
  expect(await waitForProjectText(page, 'forge_01')).toBe(true)

  // 工程资料里也放一处
  await page.goto(`${APP}story/${ifid}/world`)
  await page.waitForSelector('button[role=tab]')
  await page.click('button[role=tab]:has-text("地点")')
  await page.click('button[aria-label="新建"]')
  await page.fill('dialog#world-create-modal input', '铁匠铺')
  await page.click('dialog#world-create-modal .btn-success')
  await page.waitForSelector('#world-field-name')
  await page.fill('#world-field-description', '打铁的地方')

  // 搜索：正文两处、工程资料一处；宏参数里的字符串不算正文
  await openSearch(page, ifid, '铁匠')
  const texts = await page.locator(RESULTS).allInnerTexts()
  expect(texts.length).toBe(3)
  expect(texts.some((item) => item.includes('正文'))).toBe(true)
  expect(texts.some((item) => item.includes('工程资料'))).toBe(true)

  // 跳转到工程资料：直接打开对应的资料
  await page.locator(RESULTS).filter({ hasText: '工程资料' }).first().click()
  await page.waitForSelector('#world-field-name')
  await expect(page.locator('#world-field-name')).toHaveValue('铁匠铺')

  // 跳转到段落正文：编辑器选中对应位置
  await openSearch(page, ifid, '铁匠')
  await page.locator(RESULTS).filter({ hasText: '正文' }).first().click()
  await page.waitForSelector('.cm-content')
  const selected = await page.evaluate(() => window.getSelection().toString())
  expect(selected).toContain('铁匠')

  // 替换：先预览，再批量选择
  await openSearch(page, ifid, '铁匠')
  await page.fill('input[aria-label="替换为"]', '铁匠师傅')
  await page.click('button:has-text("预览替换")')
  await expect(page.locator('text=将替换 3 处')).toBeVisible()
  const boxes = page.locator('section ul label input[type=checkbox]')
  await expect(boxes).toHaveCount(3)
  await boxes.first().uncheck()
  await page.click('button:has-text("执行替换")')

  expect(await waitForProjectText(page, '铁匠师傅')).toBe(true)
  const saved = await readProjects(page)
  const project = saved.story[0]
  const about = project.passage.find((passage) => passage.name === 'about')
  // 取消勾选的第一处没有变；宏参数里的字符串没有被替换
  expect(about.data.startsWith('铁匠在铺子里。')).toBe(true)
  expect(about.data).toContain('<<if $smith>>铁匠师傅在。<</if>>')
  expect(about.data).toContain('<<set $who to "铁匠">>')
  // 勾选的工程资料已替换
  expect(project.world.locations[0].name).toBe('铁匠师傅铺')

  // 执行前创建了保护版本，可以在历史版本里恢复
  const labels = await safetySnapshots(page)
  expect(labels.some((label) => String(label).includes('全局替换前'))).toBe(true)

  expect(errors).toEqual([])
})