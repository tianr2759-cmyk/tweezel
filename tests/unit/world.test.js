// 运行：npm run test:unit
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  WORLD_VERSION,
  emptyWorld,
  normalizeEntity,
  normalizeWorld,
  ensureWorld,
  createEntity,
  deleteEntity,
  removePassageRefs,
  flattenLocations,
  locationPath,
  worldCounts
} from '../../src/services/world/model.js'
import { passageIndex, danglingPassageRefs, findAttributeReferences } from '../../src/services/world/analysis.js'
import { parseBackup } from '../../src/services/importExport.js'
import { serializeTwee } from '../../src/services/twee.js'
import { buildStoryDataHtml } from '../../src/services/gameBuilder.js'

const storyWith = (passages) => ({
  title: '黑鸦领',
  ifid: 'IFID-1',
  startNode: '1',
  userStyle: '',
  userScript: '',
  passage: passages
})

test('空世界包含五个集合、物品配置与版本号', () => {
  const world = emptyWorld()
  assert.equal(world.version, WORLD_VERSION)
  assert.deepEqual(world.locations, [])
  assert.deepEqual(world.npcs, [])
  assert.deepEqual(world.attributes, [])
  assert.deepEqual(world.quests, [])
  assert.deepEqual(world.items, [])
  assert.deepEqual(world.itemConfig, {
    attributes: [],
    export: { shape: 'object', fields: ['name', 'description', 'category', 'price', 'weight', 'rarity'], variable: '$items', numeric: false }
  })
})

test('规范化：垃圾输入得到空集合，未知字段原样保留', () => {
  assert.deepEqual(normalizeWorld(null), emptyWorld())
  assert.deepEqual(normalizeWorld({ locations: 'x', npcs: [null, 3] }), emptyWorld())
  const world = normalizeWorld({ custom: { keep: true }, locations: [{ id: 'a', name: '集市', extra: '保留我' }] })
  assert.deepEqual(world.custom, { keep: true })
  assert.equal(world.locations[0].extra, '保留我')
  assert.equal(world.locations[0].name, '集市')
  assert.deepEqual(world.locations[0].tags, [])
  assert.deepEqual(world.locations[0].neighbors, [])
})

test('规范化：地点字段补齐默认值，相邻地点去重并保留未选目标的行', () => {
  const location = normalizeEntity('locations', {
    id: 'loc-1',
    name: '酒馆',
    parentId: 7,
    tags: '酒馆, 室内\n酒馆',
    important: 'yes',
    neighbors: [
      { toId: 'loc-2', kind: 'indoor', travelTime: '5 分钟' },
      { toId: 'loc-2', kind: 'special' },
      { toId: null },
      'nope'
    ]
  })
  assert.equal(location.parentId, '7')
  assert.deepEqual(location.tags, ['酒馆', '室内'])
  assert.equal(location.important, false)
  assert.equal(location.neighbors.length, 2)
  assert.deepEqual(location.neighbors[0], { toId: 'loc-2', kind: 'indoor', travelTime: '5 分钟', condition: '', note: '' })
  assert.deepEqual(location.neighbors[1], { toId: '', kind: 'road', travelTime: '', condition: '', note: '' })
  const fallback = normalizeEntity('locations', { neighbors: [{ toId: 'x', kind: 'weird' }] })
  assert.equal(fallback.neighbors[0].kind, 'road')
})

test('规范化：任务阶段补编号，完成方式按行拆分，类型与属性类型有默认值', () => {
  const quest = normalizeEntity('quests', {
    id: 'q1',
    type: 'unknown',
    stages: [{ name: '调查', solutions: '交涉\n\n击败强盗' }, { id: 's1' }, { id: 's1' }]
  })
  assert.equal(quest.type, 'side')
  assert.equal(quest.stages.length, 3)
  assert.deepEqual(quest.stages[0].solutions, ['交涉', '击败强盗'])
  assert.ok(quest.stages[0].id.length > 0)
  assert.equal(quest.stages[1].id, 's1')
  assert.notEqual(quest.stages[2].id, 's1')
  assert.equal(normalizeEntity('attributes', { id: 'a1' }).kind, 'attribute')
  assert.equal(normalizeEntity('attributes', { id: 'a2', kind: 'skill' }).kind, 'skill')
  assert.equal(normalizeEntity('npcs', { id: 'n1' }).locationId, null)
})

test('规范化：编号重复时保留数据只换编号', () => {
  const world = normalizeWorld({ locations: [{ id: 'same', name: '甲' }, { id: 'same', name: '乙' }] })
  assert.equal(world.locations.length, 2)
  assert.notEqual(world.locations[0].id, world.locations[1].id)
  assert.deepEqual(world.locations.map((l) => l.name), ['甲', '乙'])
})

test('ensureWorld：旧工程得到空世界，已有资料被规范化', () => {
  const legacy = storyWith([{ name: 'start', pid: '1', data: '' }])
  const world = ensureWorld(legacy)
  assert.deepEqual(world, emptyWorld())
  assert.equal(legacy.world, world)
  const existing = storyWith([])
  existing.world = { locations: [{ id: 'a', name: '集市' }] }
  const normalized = ensureWorld(existing)
  assert.equal(normalized.locations[0].important, false)
  assert.equal(existing.world, normalized)
  const untouched = storyWith([])
  untouched.world = emptyWorld()
  assert.equal(ensureWorld(untouched), untouched.world)
})

test('删除地点：清理上级、相邻、常驻人物与任务引用，下级地点变为顶层', () => {
  const world = emptyWorld()
  const town = createEntity(world, 'locations', { name: '中心城镇', neighbors: [{ toId: 'market', kind: 'road' }] }, { id: 'town' })
  const market = createEntity(world, 'locations', { name: '集市', parentId: 'town', neighbors: [{ toId: 'town', kind: 'road' }] }, { id: 'market' })
  const smithy = createEntity(world, 'locations', { name: '铁匠铺', parentId: 'market' }, { id: 'smithy' })
  createEntity(world, 'npcs', { name: '铁匠', locationId: 'market' }, { id: 'smith' })
  createEntity(world, 'quests', { name: '失踪的商队', locationIds: ['market', 'smithy'] }, { id: 'q1' })
  const result = deleteEntity(world, 'locations', 'market')
  assert.equal(result.removed, 1)
  assert.equal(result.cleaned, 4)
  assert.equal(world.locations.length, 2)
  assert.equal(smithy.parentId, null)
  assert.deepEqual(town.neighbors, [])
  assert.equal(world.npcs[0].locationId, null)
  assert.deepEqual(world.quests[0].locationIds, ['smithy'])
  assert.deepEqual(deleteEntity(world, 'locations', 'nope'), { removed: 0, cleaned: 0 })
})

test('删除人物与任务：清理各处引用', () => {
  const world = emptyWorld()
  createEntity(world, 'locations', { name: '酒馆', npcIds: ['n1', 'n2'], questIds: ['q1'] }, { id: 'l1' })
  createEntity(world, 'npcs', { name: '甲', relatedNpcIds: ['n2'], questIds: ['q1'] }, { id: 'n1' })
  createEntity(world, 'npcs', { name: '乙' }, { id: 'n2' })
  createEntity(world, 'quests', { name: '任务', npcIds: ['n1', 'n2'] }, { id: 'q1' })
  deleteEntity(world, 'npcs', 'n2')
  assert.deepEqual(world.locations[0].npcIds, ['n1'])
  assert.deepEqual(world.npcs[0].relatedNpcIds, [])
  assert.deepEqual(world.quests[0].npcIds, ['n1'])
  deleteEntity(world, 'quests', 'q1')
  assert.deepEqual(world.locations[0].questIds, [])
  assert.deepEqual(world.npcs[0].questIds, [])
})

test('段落删除后清理关联，其他段落不受影响', () => {
  const world = emptyWorld()
  createEntity(world, 'locations', { name: '集市', passages: ['1', '2'] }, { id: 'l1' })
  createEntity(world, 'npcs', { name: '商人', passages: ['2'] }, { id: 'n1' })
  createEntity(world, 'quests', { name: '任务', passages: ['3'] }, { id: 'q1' })
  assert.equal(removePassageRefs(world, 2), 2)
  assert.deepEqual(world.locations[0].passages, ['1'])
  assert.deepEqual(world.npcs[0].passages, [])
  assert.deepEqual(world.quests[0].passages, ['3'])
  assert.equal(removePassageRefs(world, '99'), 0)
})

test('地点层级：按深度优先展开，成环与父节点缺失的地点标记为 detached', () => {
  const world = emptyWorld()
  createEntity(world, 'locations', { name: '黑鸦领' }, { id: 'root' })
  createEntity(world, 'locations', { name: '中心城镇', parentId: 'root' }, { id: 'town' })
  createEntity(world, 'locations', { name: '集市', parentId: 'town' }, { id: 'market' })
  createEntity(world, 'locations', { name: '酒馆', parentId: 'town' }, { id: 'inn' })
  createEntity(world, 'locations', { name: '孤儿', parentId: 'missing' }, { id: 'orphan' })
  createEntity(world, 'locations', { name: '环甲', parentId: 'ring-b' }, { id: 'ring-a' })
  createEntity(world, 'locations', { name: '环乙', parentId: 'ring-a' }, { id: 'ring-b' })
  const flat = flattenLocations(world)
  const order = flat.map((item) => item.entity.name)
  assert.deepEqual(order.slice(0, 4), ['黑鸦领', '中心城镇', '集市', '酒馆'])
  assert.equal(flat[0].depth, 0)
  assert.equal(flat[2].depth, 2)
  const orphan = flat.find((item) => item.entity.id === 'orphan')
  assert.equal(orphan.depth, 0)
  assert.equal(orphan.detached, false)
  assert.deepEqual(flat.filter((item) => item.detached).map((item) => item.entity.name).sort(), ['环乙', '环甲'])
  assert.deepEqual(locationPath(world, 'market').map((l) => l.name), ['黑鸦领', '中心城镇', '集市'])
  assert.deepEqual(locationPath(world, 'ring-a').map((l) => l.name), ['环乙', '环甲'])
  assert.deepEqual(worldCounts(world), { locations: 7, npcs: 0, attributes: 0, quests: 0, items: 0, factions: 0, worldStates: 0, events: 0 })
})

test('关联查询：段落反查与失效引用', () => {
  const world = emptyWorld()
  createEntity(world, 'locations', { name: '集市', passages: ['1'] }, { id: 'l1' })
  createEntity(world, 'npcs', { name: '商人', passages: ['1', '9'] }, { id: 'n1' })
  const index = passageIndex(world)
  assert.deepEqual(index.get('1').map((item) => item.name), ['集市', '商人'])
  const story = storyWith([{ name: 'start', pid: '1', data: '' }])
  assert.deepEqual(danglingPassageRefs(world, story), [{ collection: 'npcs', id: 'n1', name: '商人', pid: '9' }])
})

test('属性引用分析：识别变量与带引号的名称，不识别裸名称', () => {
  const story = storyWith([
    { name: '铁匠铺', pid: '1', data: '<<if $player.knowledge gte 5>>高阶训练<</if>>' },
    { name: '书房', pid: '2', data: '<<check "学识" 9 "study_01">>成功<</check>>' },
    { name: '闲聊', pid: '3', data: '你的学识还不够。' },
    { name: '无关', pid: '4', data: '普通段落' }
  ])
  const refs = findAttributeReferences(story, { name: '学识', variable: '$player.knowledge' })
  assert.deepEqual(refs.map((r) => r.pid), ['1', '2'])
  assert.deepEqual(refs[0].reasons, ['variable'])
  assert.deepEqual(refs[1].reasons, ['name'])
  assert.deepEqual(findAttributeReferences(story, { name: '', variable: '' }), [])
  assert.deepEqual(findAttributeReferences(story, null), [])
})

test('工程资料不进入导出的游戏与 Twee，备份往返保留资料', () => {
  const story = storyWith([{ name: 'start', pid: '1', tags: '', data: '集市里人声鼎沸。' }])
  story.world = emptyWorld()
  createEntity(story.world, 'locations', { name: '集市', description: '绝密设定', key: 'market' }, { id: 'l1' })
  createEntity(story.world, 'npcs', { name: '商人', background: '绝密人物背景' }, { id: 'n1' })
  const format = { name: 'SugarCube', version: '2.37.3' }
  const html = buildStoryDataHtml(story, format)
  const twee = serializeTwee(story, format)
  for (const output of [html, twee]) {
    assert.equal(output.includes('绝密设定'), false)
    assert.equal(output.includes('绝密人物背景'), false)
    assert.equal(output.includes('market'), false)
  }
  assert.ok(html.includes('集市里人声鼎沸。'))

  const backup = JSON.stringify([story])
  const parsed = parseBackup(backup)
  assert.equal(parsed.ok, true)
  assert.equal(parsed.stories[0].world.locations[0].name, '集市')
  assert.equal(parsed.stories[0].world.npcs[0].background, '绝密人物背景')
})