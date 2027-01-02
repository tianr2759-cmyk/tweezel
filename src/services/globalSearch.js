// 全局搜索与替换（纯函数）。
// 搜索覆盖段落标题、正文、故事变量、临时变量、宏名称、检定编号、标签、剧情链接与世界资料。
// 替换只在语义明确的位置进行：纯文本、变量名、宏名、检定编号、标签与世界资料的文本字段。
// 段落标题与链接目标不在这里替换（重命名请用段落管理），以免制造断链；
// 也不做跨结构的简单字符串替换，宏参数、链接写法与注释里的内容不会被改写。

import { tokenize } from './sugarCube.js'
import { parseStaticLinks } from './passageLinks.js'

export const SEARCH_SCOPES = ['title', 'text', 'variable', 'temp', 'macro', 'check', 'tag', 'link', 'world']
export const REPLACE_SCOPES = ['text', 'variable', 'temp', 'macro', 'check', 'tag', 'world']

const WORLD_COLLECTIONS = ['locations', 'npcs', 'attributes', 'quests', 'items', 'factions', 'worldStates', 'events']
// 内部编号与引用编号不是资料内容，不参与搜索与替换。
const SKIP_KEYS = new Set(['id', 'passages', 'parentId', 'locationId', 'npcIds', 'questIds', 'locationIds', 'relatedNpcIds', 'prerequisiteIds', 'toId'])

function escapeRegExp(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

// 按检定生成器的开标签模板构造带编号分组的正则；浏览器不支持 indices 时返回 null（跳过检定编号）。
function checkIdPattern(config) {
  const source = config && typeof config.open === 'string' ? config.open : ''
  if (!source) return null
  let pattern = ''
  let group = 0
  let idGroup = -1
  for (const part of source.split(/(\{\w+\})/)) {
    if (part === '{macro}') pattern += escapeRegExp((config && config.macro) || 'check')
    else if (part === '{attr}') pattern += '[^"]*'
    else if (part === '{difficulty}') pattern += '[^"\\s>]+'
    else if (part === '{id}') {
      group++
      idGroup = group
      pattern += '([^"\\s>]+)'
    } else if (part) pattern += escapeRegExp(part)
  }
  if (idGroup === -1) return null
  try {
    return { regex: new RegExp(pattern, 'gd'), idGroup }
  } catch (e) {
    return null
  }
}

function stringLeaves(value, path, out) {
  if (typeof value === 'string') {
    if (value !== '') out.push({ path, value })
    return out
  }
  if (Array.isArray(value)) {
    value.forEach((item, index) => stringLeaves(item, path.concat(index), out))
    return out
  }
  if (value && typeof value === 'object') {
    for (const key of Object.keys(value)) {
      if (SKIP_KEYS.has(key)) continue
      stringLeaves(value[key], path.concat(key), out)
    }
  }
  return out
}

function getPath(root, path) {
  let current = root
  for (const key of path) {
    if (current === null || typeof current !== 'object') return undefined
    current = current[key]
  }
  return current
}

function setPath(root, path, value) {
  let current = root
  for (let i = 0; i < path.length - 1; i++) {
    if (current === null || typeof current !== 'object') return false
    current = current[path[i]]
  }
  if (current === null || typeof current !== 'object') return false
  current[path[path.length - 1]] = value
  return true
}

// 在 [from, to) 范围内找出全部出现位置（不重叠）。
function collect(list, scope, text, from, to, needle, finder, meta) {
  let index = finder(text, from)
  while (index !== -1 && index + needle.length <= to) {
    list.push({ scope, from: index, to: index + needle.length, before: text.slice(index, index + needle.length), snippet: text.slice(Math.max(from, index - 24), Math.min(to, index + needle.length + 24)), ...meta })
    index = finder(text, index + Math.max(1, needle.length))
  }
}

export function searchProject(project, query, options = {}) {
  const needle = String(query == null ? '' : query)
  if (needle === '') return { results: [], counts: {} }
  const scopes = new Set(options.scopes && options.scopes.length > 0 ? options.scopes : SEARCH_SCOPES)
  const caseSensitive = options.caseSensitive === true
  const lowered = needle.toLowerCase()
  const finder = (text, from) => (caseSensitive ? text.indexOf(needle, from) : text.toLowerCase().indexOf(lowered, from))
  const results = []
  const passages = project && Array.isArray(project.passage) ? project.passage : []

  for (const passage of passages) {
    const pid = String(passage.pid)
    const base = { pid, name: passage.name }
    if (scopes.has('title') && typeof passage.name === 'string') {
      collect(results, 'title', passage.name, 0, passage.name.length, needle, finder, { ...base, field: 'name' })
    }
    if (scopes.has('tag') && typeof passage.tags === 'string') {
      collect(results, 'tag', passage.tags, 0, passage.tags.length, needle, finder, { ...base, field: 'tags' })
    }
    const data = typeof passage.data === 'string' ? passage.data : ''
    if (data === '') continue
    const needsTokens = scopes.has('text') || scopes.has('variable') || scopes.has('temp') || scopes.has('macro')
    const needsLinks = scopes.has('link')
    if (needsTokens || needsLinks) {
      const tokens = tokenize(data)
      for (const token of tokens) {
        if (token.type === 'text' && scopes.has('text')) collect(results, 'text', data, token.from, token.to, needle, finder, { ...base, field: 'data' })
        else if (token.type === 'variable' && scopes.has('variable')) collect(results, 'variable', data, token.from, token.to, needle, finder, { ...base, field: 'data' })
        else if (token.type === 'temp' && scopes.has('temp')) collect(results, 'temp', data, token.from, token.to, needle, finder, { ...base, field: 'data' })
        else if (token.type === 'macro' && scopes.has('macro')) {
          const nameFrom = token.from + 2
          collect(results, 'macro', data, nameFrom, nameFrom + token.name.length, needle, finder, { ...base, field: 'data' })
        }
        // 宏标签整体是一个 token：参数里的变量需要单独扫描（字符串字面量里的不算）
        if (token.type === 'macro' && (scopes.has('variable') || scopes.has('temp'))) {
          const argsFrom = token.from + 2 + token.name.length
          const argsTo = token.to - 2
          for (const inner of tokenize(data.slice(argsFrom, argsTo))) {
            if (inner.type === 'variable' && scopes.has('variable')) collect(results, 'variable', data, argsFrom + inner.from, argsFrom + inner.to, needle, finder, { ...base, field: 'data' })
            else if (inner.type === 'temp' && scopes.has('temp')) collect(results, 'temp', data, argsFrom + inner.from, argsFrom + inner.to, needle, finder, { ...base, field: 'data' })
          }
        }
      }
      if (needsLinks) {
        for (const link of parseStaticLinks(data)) {
          collect(results, 'link', data, link.targetStart, link.targetEnd, needle, finder, { ...base, field: 'data' })
        }
      }
    }
    if (scopes.has('check')) {
      const built = checkIdPattern(options.checkConfig)
      if (built) {
        for (const match of data.matchAll(built.regex)) {
          const span = match.indices && match.indices[built.idGroup]
          if (!span) continue
          collect(results, 'check', data, span[0], span[1], needle, finder, { ...base, field: 'data' })
        }
      }
    }
  }

  if (scopes.has('world') && project && project.world && typeof project.world === 'object') {
    for (const collection of WORLD_COLLECTIONS) {
      const list = Array.isArray(project.world[collection]) ? project.world[collection] : []
      for (const entity of list) {
        if (!entity || typeof entity !== 'object') continue
        for (const leaf of stringLeaves(entity, [], [])) {
          collect(results, 'world', leaf.value, 0, leaf.value.length, needle, finder, {
            collection,
            entityId: entity.id,
            entityName: entity.name || '',
            path: leaf.path
          })
        }
      }
    }
  }

  const counts = {}
  for (const result of results) counts[result.scope] = (counts[result.scope] || 0) + 1
  results.forEach((result, index) => {
    result.id = index
    result.replaceable = REPLACE_SCOPES.includes(result.scope)
  })
  return { results, counts }
}

// 替换计划：只包含语义明确的位置。执行前必须先看预览。
export function planReplace(project, query, replacement, options = {}) {
  const scopes = (options.scopes && options.scopes.length > 0 ? options.scopes : SEARCH_SCOPES).filter((scope) => REPLACE_SCOPES.includes(scope))
  const search = searchProject(project, query, { ...options, scopes })
  const text = String(replacement == null ? '' : replacement)
  const changes = search.results.map((result) => ({ ...result, replacement: text }))
  const counts = {}
  for (const change of changes) counts[change.scope] = (counts[change.scope] || 0) + 1
  return { changes, counts, total: changes.length }
}

// 执行替换。执行前逐条核对原文，对不上就跳过（数据在预览之后被改过）。
export function applyReplace(project, changes, replacement) {
  const text = String(replacement == null ? '' : replacement)
  const passages = project && Array.isArray(project.passage) ? project.passage : []
  let applied = 0
  let skipped = 0

  const byField = new Map()
  const world = []
  for (const change of changes || []) {
    if (change.scope === 'world') world.push(change)
    else {
      const key = change.pid + '|' + change.field
      if (!byField.has(key)) byField.set(key, [])
      byField.get(key).push(change)
    }
  }

  for (const [key, list] of byField) {
    const [pid, field] = key.split('|')
    const passage = passages.find((item) => String(item.pid) === pid)
    if (!passage || typeof passage[field] !== 'string') {
      skipped += list.length
      continue
    }
    let value = passage[field]
    // 从后往前替换，保证前面的偏移量不失效
    for (const change of list.slice().sort((a, b) => b.from - a.from)) {
      if (value.slice(change.from, change.to) !== change.before) {
        skipped++
        continue
      }
      value = value.slice(0, change.from) + text + value.slice(change.to)
      applied++
    }
    passage[field] = value
  }

  for (const change of world) {
    const list = project && project.world && Array.isArray(project.world[change.collection]) ? project.world[change.collection] : []
    const entity = list.find((item) => item && item.id === change.entityId)
    const current = entity ? getPath(entity, change.path) : undefined
    if (typeof current !== 'string' || current.slice(change.from, change.to) !== change.before) {
      skipped++
      continue
    }
    if (!setPath(entity, change.path, current.slice(0, change.from) + text + current.slice(change.to))) {
      skipped++
      continue
    }
    applied++
  }

  return { applied, skipped }
}