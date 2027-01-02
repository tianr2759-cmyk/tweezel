// 地区地图的纯逻辑：节点位置、连线合并与视图计算。
// 地区地图表现游戏世界的空间关系，与剧情流程图是两个概念；
// 这里只处理编辑器里的资料，不生成也不改变任何游戏内的地图运行逻辑。

import { flattenLocations } from './model.js'

export const NODE_WIDTH = 150
export const NODE_HEIGHT = 60
export const MIN_SCALE = 0.2
export const MAX_SCALE = 2

const FALLBACK_COLUMNS = 3
const FALLBACK_GAP_X = 220
const FALLBACK_GAP_Y = 130
const FALLBACK_ORIGIN = 60

// 一对地点的稳定键（与顺序无关）。
export function pairKey(a, b) {
  return a < b ? a + '|' + b : b + '|' + a
}

// 节点位置：没有显式位置的地点按层级展开顺序排成网格。
export function nodePositions(world) {
  const positions = new Map()
  flattenLocations(world).forEach((item, index) => {
    const map = item.entity.map
    positions.set(item.entity.id, map
      ? { x: map.x, y: map.y }
      : {
          x: FALLBACK_ORIGIN + (index % FALLBACK_COLUMNS) * FALLBACK_GAP_X,
          y: FALLBACK_ORIGIN + Math.floor(index / FALLBACK_COLUMNS) * FALLBACK_GAP_Y
        })
  })
  return positions
}

// 合并所有相邻记录：同一对地点只算一条连线，保留两个方向的记录。
export function collectLinks(world) {
  const list = world && Array.isArray(world.locations) ? world.locations : []
  const ids = new Set(list.map((location) => location.id))
  const groups = new Map()
  for (const location of list) {
    for (const link of location.neighbors || []) {
      if (!ids.has(link.toId)) continue
      const key = pairKey(location.id, link.toId)
      if (!groups.has(key)) groups.set(key, { key, a: location.id, b: link.toId, links: [] })
      groups.get(key).links.push({
        from: location.id,
        to: link.toId,
        kind: link.kind,
        travelTime: link.travelTime,
        condition: link.condition,
        note: link.note
      })
    }
  }
  return [...groups.values()]
}

export function findPair(world, aId, bId) {
  const key = pairKey(aId, bId)
  return collectLinks(world).find((pair) => pair.key === key) || null
}

function upsertLink(location, toId, patch) {
  const index = location.neighbors.findIndex((link) => link.toId === toId)
  if (index === -1) location.neighbors.push({ toId, ...patch })
  else location.neighbors[index] = { ...location.neighbors[index], ...patch }
}

// 在地图上创建或修改连线：两个方向都写入相同的数据，保持一致。
export function linkPair(world, aId, bId, data = {}) {
  if (!world || !Array.isArray(world.locations) || aId === bId) return false
  const a = world.locations.find((location) => location.id === aId)
  const b = world.locations.find((location) => location.id === bId)
  if (!a || !b) return false
  const patch = {
    kind: data.kind || 'road',
    travelTime: data.travelTime || '',
    condition: data.condition || '',
    note: data.note || ''
  }
  upsertLink(a, bId, patch)
  upsertLink(b, aId, patch)
  return true
}

// 删除一对地点之间的连线（两个方向都删除，不影响其它连线）。
export function unlinkPair(world, aId, bId) {
  if (!world || !Array.isArray(world.locations)) return 0
  let removed = 0
  for (const location of world.locations) {
    if (location.id !== aId && location.id !== bId) continue
    const other = location.id === aId ? bId : aId
    const before = location.neighbors.length
    location.neighbors = location.neighbors.filter((link) => link.toId !== other)
    removed += before - location.neighbors.length
  }
  return removed
}

// 让所有节点落在可视区域内。
export function fitView(positions, width, height, padding = 48) {
  const points = [...positions.values()]
  if (points.length === 0 || !(width > 0) || !(height > 0)) return { scale: 1, offsetX: 0, offsetY: 0 }
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const point of points) {
    minX = Math.min(minX, point.x)
    maxX = Math.max(maxX, point.x)
    minY = Math.min(minY, point.y)
    maxY = Math.max(maxY, point.y)
  }
  const spanX = maxX - minX + NODE_WIDTH + padding * 2
  const spanY = maxY - minY + NODE_HEIGHT + padding * 2
  const raw = Math.min(width / spanX, height / spanY)
  const scale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, raw))
  const centerX = (minX + maxX) / 2
  const centerY = (minY + maxY) / 2
  return {
    scale,
    offsetX: width / 2 - centerX * scale,
    offsetY: height / 2 - centerY * scale
  }
}