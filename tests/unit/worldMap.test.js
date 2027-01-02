// 运行：npm run test:unit
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { emptyWorld, createEntity, normalizeEntity } from '../../src/services/world/model.js'
import { pairKey, nodePositions, collectLinks, findPair, linkPair, unlinkPair, fitView, MIN_SCALE, MAX_SCALE } from '../../src/services/world/map.js'

test('地点的地图位置：数字与数字字符串可用，其它值视为没有位置', () => {
  assert.deepEqual(normalizeEntity('locations', { id: 'a', map: { x: 10, y: -20 } }).map, { x: 10, y: -20 })
  assert.deepEqual(normalizeEntity('locations', { id: 'b', map: { x: '30', y: '40' } }).map, { x: 30, y: 40 })
  assert.equal(normalizeEntity('locations', { id: 'c', map: { x: null, y: 1 } }).map, null)
  assert.equal(normalizeEntity('locations', { id: 'd' }).map, null)
  assert.equal(normalizeEntity('locations', { id: 'e', map: 'x' }).map, null)
})

test('节点位置：显式位置优先，没有位置的按层级展开顺序排成网格', () => {
  const world = emptyWorld()
  createEntity(world, 'locations', { name: '甲', map: { x: 500, y: 500 } }, { id: 'a' })
  createEntity(world, 'locations', { name: '乙' }, { id: 'b' })
  createEntity(world, 'locations', { name: '丙', parentId: 'a' }, { id: 'c' })
  const positions = nodePositions(world)
  assert.deepEqual(positions.get('a'), { x: 500, y: 500 })
  // 展开顺序是 甲、丙（甲的下级）、乙
  assert.deepEqual(positions.get('c'), { x: 280, y: 60 })
  assert.deepEqual(positions.get('b'), { x: 500, y: 60 })
})

test('连线合并：同一对地点只算一条，保留两个方向的记录，忽略指向不存在地点的记录', () => {
  const world = emptyWorld()
  createEntity(world, 'locations', { name: '甲', neighbors: [{ toId: 'b', kind: 'indoor', travelTime: '5 分钟' }, { toId: 'ghost', kind: 'road' }] }, { id: 'a' })
  createEntity(world, 'locations', { name: '乙', neighbors: [{ toId: 'a', kind: 'road' }] }, { id: 'b' })
  const pairs = collectLinks(world)
  assert.equal(pairs.length, 1)
  assert.equal(pairs[0].links.length, 2)
  assert.deepEqual(pairs[0].links.map((link) => link.from).sort(), ['a', 'b'])
  assert.equal(findPair(world, 'b', 'a').key, pairKey('a', 'b'))
  assert.equal(findPair(world, 'a', 'zzz'), null)
})

test('创建与修改连线：两个方向写入相同数据', () => {
  const world = emptyWorld()
  createEntity(world, 'locations', { name: '甲' }, { id: 'a' })
  createEntity(world, 'locations', { name: '乙' }, { id: 'b' })
  assert.equal(linkPair(world, 'a', 'b', { kind: 'special', travelTime: '半小时', condition: '需要钥匙', note: '暗门' }), true)
  assert.deepEqual(world.locations[0].neighbors, [{ toId: 'b', kind: 'special', travelTime: '半小时', condition: '需要钥匙', note: '暗门' }])
  assert.deepEqual(world.locations[1].neighbors, [{ toId: 'a', kind: 'special', travelTime: '半小时', condition: '需要钥匙', note: '暗门' }])
  linkPair(world, 'b', 'a', { kind: 'indoor', travelTime: '10 分钟', condition: '', note: '' })
  assert.deepEqual(world.locations[0].neighbors, [{ toId: 'b', kind: 'indoor', travelTime: '10 分钟', condition: '', note: '' }])
  assert.deepEqual(world.locations[1].neighbors, [{ toId: 'a', kind: 'indoor', travelTime: '10 分钟', condition: '', note: '' }])
  assert.equal(collectLinks(world).length, 1)
  assert.equal(linkPair(world, 'a', 'a', {}), false)
  assert.equal(linkPair(world, 'a', 'zzz', {}), false)
})

test('删除连线：只删除这一对，不影响其它连线', () => {
  const world = emptyWorld()
  createEntity(world, 'locations', { name: '甲', neighbors: [{ toId: 'c', kind: 'road' }] }, { id: 'a' })
  createEntity(world, 'locations', { name: '乙' }, { id: 'b' })
  createEntity(world, 'locations', { name: '丙' }, { id: 'c' })
  linkPair(world, 'a', 'b', { kind: 'road' })
  assert.equal(unlinkPair(world, 'a', 'b'), 2)
  assert.deepEqual(world.locations[0].neighbors, [{ toId: 'c', kind: 'road', travelTime: '', condition: '', note: '' }])
  assert.deepEqual(world.locations[1].neighbors, [])
  assert.equal(collectLinks(world).length, 1)
  assert.equal(unlinkPair(world, 'a', 'b'), 0)
})

test('适应视图：全部节点落在可视区域内，缩放有上下限', () => {
  const positions = new Map([['a', { x: 0, y: 0 }], ['b', { x: 400, y: 200 }]])
  const view = fitView(positions, 800, 600)
  assert.ok(view.scale > 0 && view.scale <= MAX_SCALE)
  for (const point of positions.values()) {
    const screenX = point.x * view.scale + view.offsetX
    const screenY = point.y * view.scale + view.offsetY
    assert.ok(screenX >= 0 && screenX <= 800)
    assert.ok(screenY >= 0 && screenY <= 600)
  }
  const tiny = fitView(new Map([['a', { x: 0, y: 0 }], ['b', { x: 100000, y: 0 }]]), 300, 300)
  assert.equal(tiny.scale, MIN_SCALE)
  assert.deepEqual(fitView(new Map(), 800, 600), { scale: 1, offsetX: 0, offsetY: 0 })
})