// 运行：npm run test:unit
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { searchProject, planReplace, applyReplace, SEARCH_SCOPES, REPLACE_SCOPES } from '../../src/services/globalSearch.js'

const CHECK_CONFIG = { macro: 'check', open: '<<{macro} "{attr}" {difficulty} "{id}">>' }

const project = () => ({
  title: '测试',
  ifid: 'IFID',
  startNode: '1',
  passage: [
    { pid: '1', name: '铁匠铺', tags: '地点 室内', data: '进入铁匠铺。<<if $smith is present>>铁匠在。<<else>>不在。<</if>>\n<<check "感知" 9 "forge_01">>发现暗门。<<failure>>没有。<</check>>\n去 [[集市]]，也可以 [[看看|酒馆]]。' },
    { pid: '2', name: '集市', tags: '', data: '集市里人声鼎沸。<<set $gold to 5>><<print _hint>>' }
  ],
  world: {
    locations: [{ id: 'l1', name: '铁匠铺', key: 'smithy', description: '打铁的地方', notes: '', fields: [{ key: '铁匠', value: '老王' }], tags: ['室内'], neighbors: [{ toId: 'l2', kind: 'road', travelTime: '10 分钟', condition: '', note: '' }], passages: ['1'] }],
    npcs: [{ id: 'n1', name: '老王', key: 'wang', role: '铁匠', faction: '商会', job: '', locationId: 'l1', background: '', traits: '', schedule: '', businessHours: '9:00-18:00', relatedNpcIds: [], questIds: [], fields: [], passages: [] }],
    quests: [{ id: 'q1', name: '失踪的商队', key: 'caravan', type: 'side', stages: [{ id: 's1', name: '调查', description: '', conditions: '', solutions: ['与强盗交涉'] }], prerequisites: '', failConditions: '', timeLimit: '', stateVariable: '', npcIds: [], locationIds: [], fields: [], passages: [] }]
  }
})

test('搜索：标题、标签、正文、变量、宏名、检定编号与链接', () => {
  const p = project()
  assert.equal(searchProject(p, '铁匠铺').counts.title, 1)
  assert.equal(searchProject(p, '室内').counts.tag, 1)
  const text = searchProject(p, '集市')
  assert.ok(text.counts.text >= 1)
  assert.equal(searchProject(p, '$smith').counts.variable, 1)
  assert.equal(searchProject(p, '_hint').counts.temp, 1)
  assert.equal(searchProject(p, 'print').counts.macro, 1)
  const check = searchProject(p, 'forge_01', { checkConfig: CHECK_CONFIG })
  assert.equal(check.counts.check, 1)
  const links = searchProject(p, '酒馆')
  assert.equal(links.counts.link, 1)
  assert.equal(searchProject(p, '').results.length, 0)
})

test('搜索：范围过滤与大小写', () => {
  const p = project()
  assert.deepEqual(searchProject(p, '铁匠铺', { scopes: ['title'] }).results.map((r) => r.scope), ['title'])
  assert.equal(searchProject(p, 'SET', { scopes: ['macro'] }).results.length, 1)
  assert.equal(searchProject(p, 'SET', { scopes: ['macro'], caseSensitive: true }).results.length, 0)
})

test('搜索：世界资料覆盖文本字段，跳过内部编号', () => {
  const p = project()
  const world = searchProject(p, '铁匠', { scopes: ['world'] })
  const labels = world.results.map((r) => r.collection + ':' + r.path.join('.'))
  assert.ok(labels.includes('locations:name'))
  assert.ok(labels.includes('npcs:role'))
  assert.ok(labels.includes('locations:fields.0.key'))
  // 内部编号与段落编号不参与搜索
  assert.equal(searchProject(p, 'l1', { scopes: ['world'] }).results.length, 0)
  assert.equal(searchProject(p, 'n1', { scopes: ['world'] }).results.length, 0)
  // 任务阶段里的文本也能搜到
  assert.equal(searchProject(p, '与强盗交涉', { scopes: ['world'] }).results.length, 1)
})

test('替换计划：只包含语义明确的位置，标题与链接不替换', () => {
  const p = project()
  const plan = planReplace(p, '集市', '中心集市')
  assert.ok(plan.changes.every((change) => REPLACE_SCOPES.includes(change.scope)))
  assert.equal(plan.changes.some((change) => change.scope === 'title' || change.scope === 'link'), false)
  // 宏参数里的文字不会被当成纯文本替换
  const macro = planReplace(p, '感知', '洞察')
  assert.equal(macro.total, 0)
  // 检定编号可以替换
  const id = planReplace(p, 'forge_01', 'forge_02', { checkConfig: CHECK_CONFIG })
  assert.equal(id.total, 1)
  assert.equal(id.changes[0].scope, 'check')
})

test('执行替换：逐条核对原文，对不上就跳过', () => {
  const p = project()
  const plan = planReplace(p, '铁匠', '铁匠师傅', { scopes: ['text', 'world'] })
  const result = applyReplace(p, plan.changes, '铁匠师傅')
  assert.equal(result.skipped, 0)
  assert.ok(result.applied >= 3)
  assert.ok(p.passage[0].data.includes('进入铁匠师傅铺。'))
  assert.equal(p.world.locations[0].name, '铁匠师傅铺')
  assert.equal(p.world.npcs[0].role, '铁匠师傅')
  // 数据在预览之后被改过：这条会被跳过
  const stale = planReplace(p, '人声鼎沸', '人声鼎沸', { scopes: ['text'] })
  p.passage[1].data = '集市里很安静。'
  const second = applyReplace(p, stale.changes, '热闹')
  assert.equal(second.applied, 0)
  assert.equal(second.skipped, 1)
  assert.equal(p.passage[1].data, '集市里很安静。')
})

test('执行替换：只执行选中的条目', () => {
  const p = project()
  const plan = planReplace(p, '铁匠', '铁匠师傅', { scopes: ['text', 'world'] })
  const first = plan.changes[0]
  const result = applyReplace(p, [first], '铁匠师傅')
  assert.equal(result.applied, 1)
  assert.equal(p.passage[0].data.includes('进入铁匠铺。'), first.scope !== 'text' || first.pid !== '1')
  assert.ok(SEARCH_SCOPES.includes('link'))
})