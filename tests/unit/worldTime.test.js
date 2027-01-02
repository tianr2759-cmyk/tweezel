// 运行：npm run test:unit
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  EVENT_KINDS,
  emptyWorld,
  normalizeEntity,
  normalizeWorld,
  createEntity,
  deleteEntity,
  removePassageRefs,
  defaultTimeConfig,
  normalizeTimeConfig
} from '../../src/services/world/model.js'
import { fillTemplate, TEMPLATE_FIELDS } from '../../src/services/world/eventTemplates.js'
import { passageIndex } from '../../src/services/world/analysis.js'

test('事件：字段补齐默认值，类型与前置事件有约束', () => {
  const event = normalizeEntity('events', {
    id: 'evt-1',
    name: '丰收节',
    kind: 'festival',
    trigger: '玩家进入集市',
    timeCondition: '第 3 天上午',
    locationCondition: '集市',
    npcCondition: '村长在场',
    prerequisiteIds: ['evt-0', 'evt-0', 7],
    effects: '物价下降',
    locationIds: ['l1'],
    npcIds: ['n1'],
    unknown: '保留'
  })
  assert.equal(event.kind, 'festival')
  assert.equal(event.trigger, '玩家进入集市')
  assert.deepEqual(event.prerequisiteIds, ['evt-0', '7'])
  assert.deepEqual(event.locationIds, ['l1'])
  assert.equal(event.unknown, '保留')
  const blank = normalizeEntity('events', { id: 'evt-2', kind: 'bogus' })
  assert.equal(blank.kind, 'other')
  assert.deepEqual(blank.prerequisiteIds, [])
  assert.equal(blank.effects, '')
  assert.ok(EVENT_KINDS.includes('festival'))
})

test('势力：关系去重并保留未选对方的行', () => {
  const faction = normalizeEntity('factions', {
    id: 'fac-1',
    name: '领主',
    relations: [{ toId: 'fac-2', standing: '敌对', note: '争夺矿场' }, { toId: 'fac-2', standing: '重复' }, { toId: null }, 'nope']
  })
  assert.deepEqual(faction.relations, [
    { toId: 'fac-2', standing: '敌对', note: '争夺矿场' },
    { toId: '', standing: '', note: '' }
  ])
  assert.deepEqual(normalizeEntity('factions', { id: 'fac-2' }).relations, [])
})

test('世界状态与人物营业时间', () => {
  const state = normalizeEntity('worldStates', { id: 'st-1', name: '桥梁状态', variable: '$bridge', initial: '完好' })
  assert.equal(state.variable, '$bridge')
  assert.equal(state.initial, '完好')
  assert.equal(normalizeEntity('worldStates', { id: 'st-2' }).variable, '')
  assert.equal(normalizeEntity('npcs', { id: 'n1', businessHours: '9:00-18:00' }).businessHours, '9:00-18:00')
  assert.equal(normalizeEntity('npcs', { id: 'n2' }).businessHours, '')
})

test('时间设置与事件模板的规范化', () => {
  assert.deepEqual(defaultTimeConfig(), { variable: '', format: '', start: '', notes: '' })
  assert.deepEqual(normalizeTimeConfig({ variable: '$time', format: '天数 + 小时', start: '第 1 天 8 点', notes: '', extra: 1 }), {
    variable: '$time',
    format: '天数 + 小时',
    start: '第 1 天 8 点',
    notes: '',
    extra: 1
  })
  const world = normalizeWorld({
    events: [{ id: 'e1', name: '事件' }],
    eventTemplates: [{ name: '条件', code: '<<if #{time}>>' }, 'nope', { code: 'x' }]
  })
  assert.deepEqual(world.eventTemplates, [{ name: '条件', code: '<<if #{time}>>' }, { name: '', code: 'x' }])
  assert.deepEqual(world.time, defaultTimeConfig())
  const empty = emptyWorld()
  assert.deepEqual(empty.factions, [])
  assert.deepEqual(empty.worldStates, [])
  assert.deepEqual(empty.events, [])
  assert.deepEqual(empty.eventTemplates, [])
  assert.deepEqual(empty.time, defaultTimeConfig())
})

test('事件模板：占位符、默认值与无法识别的占位符', () => {
  const event = {
    name: '丰收节',
    key: 'harvest',
    trigger: '进入集市',
    timeCondition: '第 3 天',
    locationCondition: '',
    npcCondition: '村长在场',
    effects: '物价下降'
  }
  assert.deepEqual(TEMPLATE_FIELDS, ['name', 'key', 'trigger', 'time', 'location', 'npc', 'effects'])
  assert.equal(fillTemplate('/* #{name} */ <<if #{time}>>#{effects}<</if>>', event), '/* 丰收节 */ <<if 第 3 天>>物价下降<</if>>')
  assert.equal(fillTemplate('#{location:集市} #{npc} #{unknown}', event), '集市 村长在场 #{unknown}')
  assert.equal(fillTemplate('#{time}', null), '')
  assert.equal(fillTemplate(null, event), '')
})

test('删除资料时清理事件与势力里的引用', () => {
  const world = emptyWorld()
  createEntity(world, 'locations', { name: '集市' }, { id: 'l1' })
  createEntity(world, 'npcs', { name: '村长' }, { id: 'n1' })
  createEntity(world, 'events', { name: '前情', locationIds: ['l1'], npcIds: ['n1'] }, { id: 'e0' })
  createEntity(world, 'events', { name: '丰收节', locationIds: ['l1'], npcIds: ['n1'], prerequisiteIds: ['e0'] }, { id: 'e1' })
  createEntity(world, 'factions', { name: '领主', relations: [{ toId: 'f2', standing: '敌对' }] }, { id: 'f1' })
  createEntity(world, 'factions', { name: '商会' }, { id: 'f2' })

  deleteEntity(world, 'locations', 'l1')
  assert.deepEqual(world.events[0].locationIds, [])
  assert.deepEqual(world.events[1].locationIds, [])
  deleteEntity(world, 'npcs', 'n1')
  assert.deepEqual(world.events[1].npcIds, [])
  deleteEntity(world, 'events', 'e0')
  assert.deepEqual(world.events[0].prerequisiteIds, [])
  assert.equal(deleteEntity(world, 'factions', 'f2').cleaned, 1)
  assert.deepEqual(world.factions[0].relations, [])
})

test('事件与世界状态参与段落关联', () => {
  const world = emptyWorld()
  createEntity(world, 'events', { name: '丰收节', passages: ['1', '9'] }, { id: 'e1' })
  createEntity(world, 'worldStates', { name: '桥梁状态', passages: ['1'] }, { id: 's1' })
  const index = passageIndex(world)
  assert.deepEqual(index.get('1').map((item) => item.name), ['桥梁状态', '丰收节'])
  assert.equal(removePassageRefs(world, '9'), 1)
  assert.deepEqual(world.events[0].passages, ['1'])
})