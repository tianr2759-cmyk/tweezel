// 运行：npm run test:unit
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  ITEM_FIELDS,
  emptyWorld,
  normalizeEntity,
  createEntity,
  deleteEntity,
  removePassageRefs,
  defaultItemConfig,
  normalizeItemConfig
} from '../../src/services/world/model.js'
import { itemsToData, buildItemsJson, buildItemsJavaScript, buildSugarCubeInit, isValidVariableName, resolveVariable } from '../../src/services/world/itemsExport.js'
import { passageIndex, danglingPassageRefs } from '../../src/services/world/analysis.js'

test('物品：字段补齐默认值，自定义属性与代码模板保留', () => {
  const item = normalizeEntity('items', {
    id: 'item-1',
    name: '铁剑',
    key: 'iron_sword',
    description: '一把旧铁剑',
    category: '武器',
    price: '120',
    weight: '3.5',
    rarity: '普通',
    attrs: { slot: 'weapon', durability: 40, empty: null },
    templates: [{ name: '获得', code: '<<addItem "iron_sword" 1>>' }, 'nope', { code: 'x' }],
    unknown: '保留'
  })
  assert.equal(item.name, '铁剑')
  assert.equal(item.price, '120')
  assert.deepEqual(item.attrs, { slot: 'weapon', durability: '40', empty: '' })
  assert.deepEqual(item.templates, [{ name: '获得', code: '<<addItem "iron_sword" 1>>' }, { name: '', code: 'x' }])
  assert.equal(item.unknown, '保留')
  const blank = normalizeEntity('items', { id: 'item-2' })
  assert.deepEqual(blank.attrs, {})
  assert.deepEqual(blank.templates, [])
  assert.equal(blank.category, '')
  assert.deepEqual(blank.passages, [])
})

test('物品配置：默认结构、去重、过滤未知字段、变量名回退', () => {
  assert.deepEqual(defaultItemConfig(), {
    attributes: [],
    export: { shape: 'object', fields: ITEM_FIELDS.slice(), variable: '$items', numeric: false }
  })
  const config = normalizeItemConfig({
    attributes: [{ key: 'slot', label: '装备槽位' }, { key: 'slot', label: '重复' }, { key: '  ', label: '空' }, 'nope'],
    export: { shape: 'array', fields: ['name', 'bogus', 'price'], variable: '  ', numeric: 'yes' }
  })
  assert.deepEqual(config.attributes, [{ key: 'slot', label: '装备槽位' }])
  assert.equal(config.export.shape, 'array')
  assert.deepEqual(config.export.fields, ['name', 'price'])
  assert.equal(config.export.variable, '$items')
  assert.equal(config.export.numeric, false)
  assert.deepEqual(normalizeItemConfig({ export: { fields: [] } }).export.fields, [])
})

test('物品导出：对象与数组形状、字段选择、自定义属性与数字导出', () => {
  const items = [
    { id: 'i1', key: 'iron_sword', name: '铁剑', description: '', category: '武器', price: '120', weight: '3.5', rarity: '普通', attrs: { slot: 'weapon' } },
    { id: 'i2', key: '', name: '无名', description: '没有标识', category: '', price: '', weight: '', rarity: '', attrs: {} }
  ]
  const object = itemsToData(items, {
    attributes: [{ key: 'slot', label: '装备槽位' }],
    export: { shape: 'object', fields: ['name', 'category', 'price'], variable: '$items', numeric: false }
  })
  assert.deepEqual(object, { iron_sword: { name: '铁剑', category: '武器', price: '120', slot: 'weapon' }, i2: { name: '无名' } })

  const array = itemsToData(items, {
    attributes: [],
    export: { shape: 'array', fields: ['name', 'price', 'weight'], variable: '$items', numeric: true }
  })
  assert.deepEqual(array, [
    { id: 'iron_sword', name: '铁剑', price: 120, weight: 3.5 },
    { id: 'i2', name: '无名' }
  ])

  // 无法解析为数字时保留文本
  const text = itemsToData([{ id: 'i3', key: 'k', name: 'n', price: '约一百', weight: '', attrs: {} }], {
    attributes: [],
    export: { shape: 'object', fields: ['price', 'weight'], variable: '$items', numeric: true }
  })
  assert.deepEqual(text, { k: { price: '约一百' } })
  assert.deepEqual(itemsToData([], defaultItemConfig()), {})
})

test('物品导出：JSON、JavaScript 与 SugarCube 初始化语句', () => {
  const items = [{ id: 'i1', key: 'iron_sword', name: '铁剑', description: '', category: '武器', price: '120', weight: '', rarity: '', attrs: {} }]
  const config = { attributes: [], export: { shape: 'object', fields: ['name', 'category', 'price'], variable: '$items', numeric: false } }
  assert.deepEqual(JSON.parse(buildItemsJson(items, config)), { iron_sword: { name: '铁剑', category: '武器', price: '120' } })
  const js = buildItemsJavaScript(items, config)
  assert.ok(js.startsWith('const $items = {'))
  assert.ok(js.trimEnd().endsWith('}'))
  const sugarCube = buildSugarCubeInit(items, config)
  assert.ok(sugarCube.startsWith('<<set $items to {'))
  assert.ok(sugarCube.trimEnd().endsWith('}>>'))
})

test('物品导出：变量名非法时退回 $items', () => {
  assert.equal(isValidVariableName('$items'), true)
  assert.equal(isValidVariableName('my items'), false)
  assert.equal(isValidVariableName('1abc'), false)
  const config = { attributes: [], export: { shape: 'object', fields: ['name'], variable: 'my items', numeric: false } }
  assert.equal(resolveVariable(config), '$items')
  assert.ok(buildItemsJavaScript([], config).startsWith('const $items = '))
  assert.ok(buildSugarCubeInit([], config).startsWith('<<set $items to '))
})

test('物品：关联段落、按段落反查与删除', () => {
  const world = emptyWorld()
  const sword = createEntity(world, 'items', { name: '铁剑', passages: ['1', '2'] }, { id: 'i1' })
  createEntity(world, 'locations', { name: '铁匠铺', passages: ['1'] }, { id: 'l1' })
  assert.deepEqual(passageIndex(world).get('1').map((item) => item.name), ['铁匠铺', '铁剑'])
  const story = { passage: [{ pid: '1', name: 'start' }] }
  assert.deepEqual(danglingPassageRefs(world, story), [{ collection: 'items', id: 'i1', name: '铁剑', pid: '2' }])
  assert.equal(removePassageRefs(world, '2'), 1)
  assert.deepEqual(sword.passages, ['1'])
  assert.deepEqual(deleteEntity(world, 'items', 'i1'), { removed: 1, cleaned: 0 })
  assert.deepEqual(world.items, [])
})

test('物品导出不修改工程数据', () => {
  const world = emptyWorld()
  createEntity(world, 'items', { name: '铁剑', key: 'iron_sword', category: '武器', price: '120' }, { id: 'i1' })
  const before = JSON.stringify(world)
  buildItemsJson(world.items, world.itemConfig)
  buildItemsJavaScript(world.items, world.itemConfig)
  buildSugarCubeInit(world.items, world.itemConfig)
  assert.equal(JSON.stringify(world), before)
})