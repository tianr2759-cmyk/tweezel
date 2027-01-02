// 世界结构与工程资料的数据模型（纯函数，不依赖 Vue 与 DOM）。
// 约定：
//   1. 资料保存在工程对象上（story.world），随完整工程备份一起导出与恢复。
//   2. 导出游戏（HTML）与 Twee 时不读取这些字段，游戏运行不依赖它们。
//   3. 这里只做编辑阶段的资料管理：不生成、不修改任何剧情代码，也不改变游戏内的地图或任务逻辑。

export const WORLD_VERSION = 1
export const COLLECTIONS = ['locations', 'npcs', 'attributes', 'quests', 'items', 'factions', 'worldStates', 'events']
export const LINK_KINDS = ['road', 'indoor', 'special']
export const QUEST_TYPES = ['main', 'side', 'hidden', 'repeatable']
export const ATTRIBUTE_KINDS = ['attribute', 'skill']
export const EVENT_KINDS = ['time', 'festival', 'region', 'quest', 'random', 'other']
// 物品可以导出到游戏里的字段。作者可以只导出其中一部分。
export const ITEM_FIELDS = ['name', 'description', 'category', 'price', 'weight', 'rarity']

const PREFIX = { locations: 'loc', npcs: 'npc', attributes: 'attr', quests: 'quest', items: 'item', factions: 'fac', worldStates: 'state', events: 'evt' }

const isPlainObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)
const asString = (v, fallback = '') => (typeof v === 'string' ? v : fallback)
const asBool = (v) => v === true
const asId = (v) => (typeof v === 'string' || typeof v === 'number') && String(v).length > 0 ? String(v) : null

function asIdList(v) {
  if (!Array.isArray(v)) return []
  const out = []
  for (const item of v) {
    const id = asId(item)
    if (id !== null && !out.includes(id)) out.push(id)
  }
  return out
}

// 标签：数组，或用逗号、换行分隔的字符串。标签内部允许空格。
function asTags(v) {
  const parts = typeof v === 'string' ? v.split(/[\n,]/) : (Array.isArray(v) ? v.filter((x) => typeof x === 'string').join('\n').split(/[\n,]/) : [])
  const out = []
  for (const part of parts) {
    const tag = part.trim()
    if (tag && !out.includes(tag)) out.push(tag)
  }
  return out
}

// 多行文本列表（每行一项），用于任务的完成方式。
function asLines(v) {
  const parts = typeof v === 'string' ? v.split(/\n/) : (Array.isArray(v) ? v.filter((x) => typeof x === 'string').join('\n').split(/\n/) : [])
  const out = []
  for (const part of parts) {
    const line = part.trim()
    if (line && !out.includes(line)) out.push(line)
  }
  return out
}

function asFields(v) {
  if (!Array.isArray(v)) return []
  return v.filter(isPlainObject).map((f) => ({ key: asString(f.key), value: asString(f.value) }))
}

// 物品的自定义属性：键值对，值统一按文本保存（不假设数值语义）。
function asAttrs(v) {
  if (!isPlainObject(v)) return {}
  const out = {}
  for (const key of Object.keys(v)) {
    const name = String(key).trim()
    if (!name) continue
    const value = v[key]
    out[name] = typeof value === 'string' ? value : (value === null || value === undefined ? '' : String(value))
  }
  return out
}

// 物品的相关代码模板：名称 + 代码。只作为资料保存，不会自动写入剧情。
function asItemTemplates(v) {
  if (!Array.isArray(v)) return []
  return v.filter(isPlainObject).map((item) => ({ name: asString(item.name), code: asString(item.code) }))
}

// 势力关系：对方势力 + 关系或态度 + 备注。尚未选择对方的行保留为空目标。
function normalizeRelations(v) {
  if (!Array.isArray(v)) return []
  const out = []
  const seen = new Set()
  for (const raw of v) {
    if (!isPlainObject(raw)) continue
    const toId = asId(raw.toId) || ''
    if (toId && seen.has(toId)) continue
    if (toId) seen.add(toId)
    out.push({ toId, standing: asString(raw.standing), note: asString(raw.note) })
  }
  return out
}

// 事件的条件代码与事件模板：名称 + 代码。模板由作者定义，只作为资料保存。
function normalizeEventTemplates(v) {
  if (!Array.isArray(v)) return []
  return v.filter(isPlainObject).map((item) => ({ name: asString(item.name), code: asString(item.code) }))
}

// 时间与日期的记录方式。只描述作者自己的规则，不引入统一的时间系统。
export function defaultTimeConfig() {
  return { variable: '', format: '', start: '', notes: '' }
}

export function normalizeTimeConfig(raw) {
  const source = isPlainObject(raw) ? raw : {}
  return {
    ...source,
    variable: asString(source.variable),
    format: asString(source.format),
    start: asString(source.start),
    notes: asString(source.notes)
  }
}

export function defaultItemConfig() {
  return {
    attributes: [],
    export: { shape: 'object', fields: ITEM_FIELDS.slice(), variable: '$items', numeric: false }
  }
}

function normalizeItemAttributes(v) {
  if (!Array.isArray(v)) return []
  const out = []
  const seen = new Set()
  for (const raw of v) {
    if (!isPlainObject(raw)) continue
    const key = asString(raw.key).trim()
    if (!key || seen.has(key)) continue
    seen.add(key)
    out.push({ key, label: asString(raw.label) })
  }
  return out
}

// 物品的数据结构与导出设置：作者定义的自定义属性、导出形状、包含字段、变量名。
export function normalizeItemConfig(raw) {
  const source = isPlainObject(raw) ? raw : {}
  const exportRaw = isPlainObject(source.export) ? source.export : {}
  const fields = Array.isArray(exportRaw.fields) ? exportRaw.fields.filter((field) => ITEM_FIELDS.includes(field)) : ITEM_FIELDS.slice()
  return {
    ...source,
    attributes: normalizeItemAttributes(source.attributes),
    export: {
      ...exportRaw,
      shape: exportRaw.shape === 'array' ? 'array' : 'object',
      fields,
      variable: asString(exportRaw.variable).trim() || '$items',
      numeric: asBool(exportRaw.numeric)
    }
  }
}

let counter = 0

// 内部编号：只在编辑器内使用，不进入剧情代码。
export function newId(prefix, random = Math.random, now = Date.now) {
  counter += 1
  return prefix + '-' + now().toString(36) + '-' + counter.toString(36) + '-' + Math.floor(random() * 1679616).toString(36)
}

function toCoordinate(v) {
  const number = typeof v === 'number' ? v : (typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN)
  return Number.isFinite(number) ? number : null
}

// 地点在地区地图上的位置；没有显式位置时返回 null，由地图按展开顺序排布。
function normalizeMapPosition(v) {
  if (!isPlainObject(v)) return null
  const x = toCoordinate(v.x)
  const y = toCoordinate(v.y)
  if (x === null || y === null) return null
  return { x, y }
}

function normalizeNeighbors(v) {
  if (!Array.isArray(v)) return []
  const out = []
  const seen = new Set()
  for (const raw of v) {
    if (!isPlainObject(raw)) continue
    // 尚未选择目标的行保留为空目标，避免作者没写完的记录在重新打开时消失。
    const toId = asId(raw.toId) || ''
    if (toId && seen.has(toId)) continue
    if (toId) seen.add(toId)
    out.push({
      toId,
      kind: LINK_KINDS.includes(raw.kind) ? raw.kind : 'road',
      travelTime: asString(raw.travelTime),
      condition: asString(raw.condition),
      note: asString(raw.note)
    })
  }
  return out
}

function normalizeStages(v) {
  if (!Array.isArray(v)) return []
  const out = []
  const seen = new Set()
  for (const raw of v) {
    if (!isPlainObject(raw)) continue
    let id = asId(raw.id)
    if (id === null || seen.has(id)) id = newId('stage')
    seen.add(id)
    out.push({
      id,
      name: asString(raw.name),
      description: asString(raw.description),
      conditions: asString(raw.conditions),
      solutions: asLines(raw.solutions)
    })
  }
  return out
}

// 规范化单条资料：补齐缺失字段，保留作者写入的未知字段（不丢弃无法识别的内容）。
export function normalizeEntity(collection, raw) {
  if (!isPlainObject(raw)) return null
  const prefix = PREFIX[collection] || 'ent'
  const common = {
    id: asId(raw.id) || newId(prefix),
    key: asString(raw.key),
    name: asString(raw.name),
    notes: asString(raw.notes),
    fields: asFields(raw.fields),
    passages: asIdList(raw.passages)
  }
  if (collection === 'locations') {
    return {
      ...raw,
      ...common,
      parentId: asId(raw.parentId),
      description: asString(raw.description),
      tags: asTags(raw.tags),
      important: asBool(raw.important),
      map: normalizeMapPosition(raw.map),
      neighbors: normalizeNeighbors(raw.neighbors),
      npcIds: asIdList(raw.npcIds),
      questIds: asIdList(raw.questIds)
    }
  }
  if (collection === 'npcs') {
    return {
      ...raw,
      ...common,
      role: asString(raw.role),
      faction: asString(raw.faction),
      job: asString(raw.job),
      locationId: asId(raw.locationId),
      background: asString(raw.background),
      traits: asString(raw.traits),
      schedule: asString(raw.schedule),
      businessHours: asString(raw.businessHours),
      relatedNpcIds: asIdList(raw.relatedNpcIds),
      questIds: asIdList(raw.questIds)
    }
  }
  if (collection === 'attributes') {
    return {
      ...raw,
      ...common,
      kind: ATTRIBUTE_KINDS.includes(raw.kind) ? raw.kind : 'attribute',
      variable: asString(raw.variable),
      description: asString(raw.description),
      initial: asString(raw.initial),
      min: asString(raw.min),
      max: asString(raw.max),
      growth: asString(raw.growth)
    }
  }
  if (collection === 'quests') {
    return {
      ...raw,
      ...common,
      type: QUEST_TYPES.includes(raw.type) ? raw.type : 'side',
      stages: normalizeStages(raw.stages),
      prerequisites: asString(raw.prerequisites),
      failConditions: asString(raw.failConditions),
      timeLimit: asString(raw.timeLimit),
      stateVariable: asString(raw.stateVariable),
      npcIds: asIdList(raw.npcIds),
      locationIds: asIdList(raw.locationIds)
    }
  }
  if (collection === 'items') {
    return {
      ...raw,
      ...common,
      description: asString(raw.description),
      category: asString(raw.category),
      price: asString(raw.price),
      weight: asString(raw.weight),
      rarity: asString(raw.rarity),
      attrs: asAttrs(raw.attrs),
      templates: asItemTemplates(raw.templates)
    }
  }
  if (collection === 'factions') {
    return {
      ...raw,
      ...common,
      description: asString(raw.description),
      relations: normalizeRelations(raw.relations)
    }
  }
  if (collection === 'worldStates') {
    return {
      ...raw,
      ...common,
      variable: asString(raw.variable),
      initial: asString(raw.initial),
      description: asString(raw.description)
    }
  }
  if (collection === 'events') {
    return {
      ...raw,
      ...common,
      kind: EVENT_KINDS.includes(raw.kind) ? raw.kind : 'other',
      trigger: asString(raw.trigger),
      timeCondition: asString(raw.timeCondition),
      locationCondition: asString(raw.locationCondition),
      npcCondition: asString(raw.npcCondition),
      prerequisiteIds: asIdList(raw.prerequisiteIds),
      effects: asString(raw.effects),
      locationIds: asIdList(raw.locationIds),
      npcIds: asIdList(raw.npcIds)
    }
  }
  return { ...raw, ...common }
}

export function emptyWorld() {
  return {
    version: WORLD_VERSION,
    locations: [],
    npcs: [],
    attributes: [],
    quests: [],
    items: [],
    factions: [],
    worldStates: [],
    events: [],
    itemConfig: defaultItemConfig(),
    time: defaultTimeConfig(),
    eventTemplates: []
  }
}

// 规范化整个世界。编号重复时保留数据、只换编号；无法识别的条目丢弃。
export function normalizeWorld(raw) {
  const source = isPlainObject(raw) ? raw : {}
  const world = { ...source, version: WORLD_VERSION }
  const seen = new Set()
  for (const collection of COLLECTIONS) {
    const list = Array.isArray(source[collection]) ? source[collection] : []
    const out = []
    for (const item of list) {
      const entity = normalizeEntity(collection, item)
      if (!entity) continue
      if (seen.has(entity.id)) entity.id = newId(PREFIX[collection] || 'ent')
      seen.add(entity.id)
      out.push(entity)
    }
    world[collection] = out
  }
  world.itemConfig = normalizeItemConfig(source.itemConfig)
  world.time = normalizeTimeConfig(source.time)
  world.eventTemplates = normalizeEventTemplates(source.eventTemplates)
  return world
}

// 取得工程的世界资料；缺失或形状不对时补齐。旧工程没有这个字段时得到空世界。
export function ensureWorld(story) {
  if (!isPlainObject(story)) return emptyWorld()
  const current = story.world
  if (!isPlainObject(current)) {
    story.world = emptyWorld()
    return story.world
  }
  const normalized = normalizeWorld(current)
  if (JSON.stringify(current) !== JSON.stringify(normalized)) story.world = normalized
  return story.world
}

export function findEntity(world, collection, id) {
  if (!world || !Array.isArray(world[collection])) return null
  return world[collection].find((entity) => entity.id === id) || null
}

export function createEntity(world, collection, patch = {}, options = {}) {
  const raw = { ...patch }
  if (options.id) raw.id = options.id
  const entity = normalizeEntity(collection, raw)
  world[collection].push(entity)
  return entity
}

// 删除资料并清理指向它的引用。删除地点不会连带删除下级地点，下级地点变为顶层。
export function deleteEntity(world, collection, id) {
  const list = world[collection]
  const index = list.findIndex((entity) => entity.id === id)
  if (index === -1) return { removed: 0, cleaned: 0 }
  list.splice(index, 1)
  let cleaned = 0
  const drop = (arr) => {
    const before = arr.length
    const next = arr.filter((item) => item !== id)
    cleaned += before - next.length
    return next
  }
  if (collection === 'locations') {
    for (const location of world.locations) {
      if (location.parentId === id) {
        location.parentId = null
        cleaned++
      }
      const before = location.neighbors.length
      location.neighbors = location.neighbors.filter((link) => link.toId !== id)
      cleaned += before - location.neighbors.length
    }
    for (const npc of world.npcs) {
      if (npc.locationId === id) {
        npc.locationId = null
        cleaned++
      }
    }
    for (const quest of world.quests) quest.locationIds = drop(quest.locationIds)
    for (const event of world.events || []) event.locationIds = drop(event.locationIds)
  } else if (collection === 'npcs') {
    for (const npc of world.npcs) npc.relatedNpcIds = drop(npc.relatedNpcIds)
    for (const location of world.locations) location.npcIds = drop(location.npcIds)
    for (const quest of world.quests) quest.npcIds = drop(quest.npcIds)
    for (const event of world.events || []) event.npcIds = drop(event.npcIds)
  } else if (collection === 'quests') {
    for (const location of world.locations) location.questIds = drop(location.questIds)
    for (const npc of world.npcs) npc.questIds = drop(npc.questIds)
  } else if (collection === 'events') {
    for (const event of world.events || []) event.prerequisiteIds = drop(event.prerequisiteIds)
  } else if (collection === 'factions') {
    for (const faction of world.factions || []) {
      const before = faction.relations.length
      faction.relations = faction.relations.filter((relation) => relation.toId !== id)
      cleaned += before - faction.relations.length
    }
  }
  return { removed: 1, cleaned }
}

// 段落被删除后，清理指向它的关联。段落编号不会再出现，因此可以安全清理。
export function removePassageRefs(world, pid) {
  const target = String(pid)
  let cleaned = 0
  for (const collection of COLLECTIONS) {
    for (const entity of world[collection]) {
      if (entity.passages.length === 0) continue
      const before = entity.passages.length
      entity.passages = entity.passages.filter((item) => item !== target)
      cleaned += before - entity.passages.length
    }
  }
  return cleaned
}

// 按层级展开地点（深度优先）。成环或父节点不存在的地点放在末尾并标记 detached。
export function flattenLocations(world) {
  const list = world && Array.isArray(world.locations) ? world.locations : []
  const ids = new Set(list.map((location) => location.id))
  const byParent = new Map()
  for (const location of list) {
    const parent = location.parentId && ids.has(location.parentId) ? location.parentId : null
    if (!byParent.has(parent)) byParent.set(parent, [])
    byParent.get(parent).push(location)
  }
  const out = []
  const visited = new Set()
  const walk = (parentId, depth) => {
    for (const location of byParent.get(parentId) || []) {
      if (visited.has(location.id)) continue
      visited.add(location.id)
      out.push({ entity: location, depth, detached: false })
      walk(location.id, depth + 1)
    }
  }
  walk(null, 0)
  for (const location of list) {
    if (!visited.has(location.id)) out.push({ entity: location, depth: 0, detached: true })
  }
  return out
}

// 从顶层到指定地点的路径（成环时截断）。
export function locationPath(world, id) {
  const list = world && Array.isArray(world.locations) ? world.locations : []
  const byId = new Map(list.map((location) => [location.id, location]))
  const path = []
  const seen = new Set()
  let current = byId.get(id) || null
  while (current && !seen.has(current.id)) {
    seen.add(current.id)
    path.unshift(current)
    current = current.parentId ? byId.get(current.parentId) || null : null
  }
  return path
}

export function worldCounts(world) {
  const counts = {}
  for (const collection of COLLECTIONS) counts[collection] = world && Array.isArray(world[collection]) ? world[collection].length : 0
  return counts
}