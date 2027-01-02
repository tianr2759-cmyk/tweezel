// 运行：npm run test:unit
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseStaticLinks, planRename, applyRename, passageLinks, orphanPassages, copyPassage } from '../../src/services/passageLinks.js'

const story = (passages, startNode = '1') => ({
  title: '测试',
  ifid: 'IFID',
  startNode,
  passage: passages.map((p, index) => ({ pid: String(index + 1), tags: '', ...p }))
})

test('解析静态链接：四种写法都能定位目标，无法确定的形式跳过', () => {
  assert.deepEqual(parseStaticLinks('[[集市]]').map((l) => l.target), ['集市'])
  assert.deepEqual(parseStaticLinks('[[去集市|集市]]').map((l) => l.target), ['集市'])
  assert.deepEqual(parseStaticLinks('[[去集市->集市]]').map((l) => l.target), ['集市'])
  assert.deepEqual(parseStaticLinks('[[集市<-去集市]]').map((l) => l.target), ['集市'])
  assert.deepEqual(parseStaticLinks('[[ 集市 ]]').map((l) => l.target), ['集市'])
  // 设值器、多个竖线、多个箭头：无法确定，跳过
  assert.deepEqual(parseStaticLinks('[[集市][$x = 1]]'), [])
  assert.deepEqual(parseStaticLinks('[[a|b|集市]]'), [])
  assert.deepEqual(parseStaticLinks('[[a->b->集市]]'), [])
  assert.deepEqual(parseStaticLinks('<<link "去集市" $target>>'), [])
  assert.deepEqual(parseStaticLinks('[[$target]]').map((l) => l.target), ['$target'])
})

test('解析静态链接：目标片段的起止位置不含两侧空白，注释里的链接不算', () => {
  const text = '前往 [[ 去集市 | 集市 ]]。'
  const [link] = parseStaticLinks(text)
  assert.equal(link.target, '集市')
  assert.equal(text.slice(link.targetStart, link.targetEnd), '集市')
  assert.deepEqual(parseStaticLinks('/* [[集市]] */ <!-- [[集市]] --> [[集市]]').map((l) => l.target), ['集市'])
})

test('重命名计划：只列出目标完全等于旧名称的静态链接', () => {
  const project = story([
    { name: '集市', data: '起点' },
    { name: '酒馆', data: '去 [[集市]]，或者 [[看看|集市]]，或者 [[集市<-离开]]，或者 [[去集市->集市]]。' },
    { name: '铁匠铺', data: '[[集市][$x = 1]] [[$target]] <<link "集市" $t>> [[酒馆]]' }
  ])
  const plan = planRename(project, '1', '中心集市')
  assert.equal(plan.ok, true)
  assert.equal(plan.name, '中心集市')
  assert.equal(plan.changes.length, 4)
  assert.deepEqual([...new Set(plan.changes.map((c) => c.pid))], ['2'])
  assert.ok(plan.changes.every((c) => c.before === '集市' && c.after === '中心集市'))
})

test('重命名计划：名称为空、相同或已存在时给出错误', () => {
  const project = story([{ name: '集市', data: '' }, { name: '酒馆', data: '' }])
  assert.equal(planRename(project, '1', '  ').error, 'empty')
  assert.equal(planRename(project, '1', '集市').error, 'same')
  assert.equal(planRename(project, '1', '酒馆').error, 'exists')
  assert.equal(planRename(project, '9', '新名字').error, 'not_found')
})

test('执行重命名：更新静态链接，保留显示文本与写法；可以只改名称', () => {
  const project = story([
    { name: '集市', data: '起点' },
    { name: '酒馆', data: '[[集市]] [[看看|集市]] [[集市<-离开]] [[去集市-> 集市 ]]' },
    { name: '铁匠铺', data: '[[集市][$x = 1]]' }
  ])
  const result = applyRename(project, '1', '中心集市')
  assert.equal(result.ok, true)
  assert.equal(result.updated, 4)
  assert.equal(project.passage[0].name, '中心集市')
  assert.equal(project.passage[1].data, '[[中心集市]] [[看看|中心集市]] [[中心集市<-离开]] [[去集市-> 中心集市 ]]')
  assert.equal(project.passage[2].data, '[[集市][$x = 1]]')

  const only = story([{ name: '集市', data: '' }, { name: '酒馆', data: '[[集市]]' }])
  const second = applyRename(only, '1', '中心集市', { updateLinks: false })
  assert.equal(second.updated, 0)
  assert.equal(only.passage[0].name, '中心集市')
  assert.equal(only.passage[1].data, '[[集市]]')
})

test('执行重命名：失败时不修改任何内容', () => {
  const project = story([{ name: '集市', data: '' }, { name: '酒馆', data: '[[集市]]' }])
  const before = JSON.stringify(project)
  assert.equal(applyRename(project, '1', '酒馆').ok, false)
  assert.equal(JSON.stringify(project), before)
})

test('入站与出站链接、孤立段落', () => {
  const project = story([
    { name: '起点', data: '[[集市]] [[不存在]]' },
    { name: '集市', data: '[[酒馆]]' },
    { name: '酒馆', data: '' },
    { name: '孤岛', data: '' }
  ])
  const links = passageLinks(project, '2')
  assert.deepEqual(links.inbound, [{ pid: '1', name: '起点' }])
  assert.deepEqual(links.outbound, [{ pid: '3', name: '酒馆' }])
  assert.deepEqual(passageLinks(project, '1').broken, [{ name: '不存在' }])
  // 起始段落不算孤立；没有任何入站链接的才是
  assert.deepEqual(orphanPassages(project), [{ pid: '4', name: '孤岛' }])
  const noStart = story([{ name: '起点', data: '' }], '9')
  assert.deepEqual(orphanPassages(noStart), [{ pid: '1', name: '起点' }])
})

test('复制段落：名称不冲突、编号取最小空缺、编辑器元数据一并复制', () => {
  const project = story([
    { name: '集市', data: '正文', tags: '地点', group: '城镇', color: 'blue' },
    { name: '集市 副本', data: '别的' }
  ])
  const copy = copyPassage(project, '1', '副本')
  assert.equal(copy.name, '集市 副本 2')
  assert.equal(copy.pid, '3')
  assert.equal(copy.data, '正文')
  assert.equal(copy.group, '城镇')
  assert.equal(copy.color, 'blue')
  assert.equal(project.passage.length, 3)
  assert.equal(copyPassage(project, '9'), null)
})