// 工程资料与剧情段落的关联分析（纯函数）。
// 局限：只做静态字符串匹配。动态生成的链接、变量拼接、宏内部的计算结果都无法识别，
// 因此结果只作为提示，作者可以手动关联段落。

import { COLLECTIONS } from './model.js'

// 段落编号 -> 关联到它的资料列表。
export function passageIndex(world) {
  const index = new Map()
  if (!world) return index
  for (const collection of COLLECTIONS) {
    const list = Array.isArray(world[collection]) ? world[collection] : []
    for (const entity of list) {
      for (const pid of entity.passages) {
        if (!index.has(pid)) index.set(pid, [])
        index.get(pid).push({ collection, id: entity.id, name: entity.name })
      }
    }
  }
  return index
}

// 指向已不存在段落的关联。
export function danglingPassageRefs(world, story) {
  const pids = new Set((story && Array.isArray(story.passage) ? story.passage : []).map((p) => String(p.pid)))
  const out = []
  for (const collection of COLLECTIONS) {
    for (const entity of (world && world[collection]) || []) {
      for (const pid of entity.passages) {
        if (!pids.has(pid)) out.push({ collection, id: entity.id, name: entity.name, pid })
      }
    }
  }
  return out
}

// 属性或技能的静态引用：段落正文里出现它的变量表达式，或出现带引号的名称（常见于检定宏参数）。
export function findAttributeReferences(story, attribute) {
  const passages = story && Array.isArray(story.passage) ? story.passage : []
  if (!attribute) return []
  const variable = typeof attribute.variable === 'string' ? attribute.variable.trim() : ''
  const name = typeof attribute.name === 'string' ? attribute.name.trim() : ''
  if (!variable && !name) return []
  const quoted = name ? ['"' + name + '"', "'" + name + "'"] : []
  const out = []
  for (const passage of passages) {
    const data = typeof passage.data === 'string' ? passage.data : ''
    const reasons = []
    if (variable && data.includes(variable)) reasons.push('variable')
    if (quoted.length > 0 && quoted.some((q) => data.includes(q))) reasons.push('name')
    if (reasons.length > 0) out.push({ pid: String(passage.pid), name: passage.name, reasons })
  }
  return out
}