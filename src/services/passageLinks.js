// 段落链接的解析、安全重命名与关系查询（纯函数）。
// 只识别 [[...]] 形式的静态链接；动态生成的链接（宏、变量拼接）既不判断也不改写。
// 注释（/* */、<!-- -->）里的内容不算链接，不会被改写。

import { analyzePassageLinks } from './linkAnalysis.js'
import { nextPid } from './storyModel.js'

const LINK_RE = /\[\[(.*?)\]\]/g
const COMMENT_RES = [/\/\*[\s\S]*?\*\//g, /<!--[\s\S]*?-->/g]

function commentRanges(text) {
  const ranges = []
  for (const re of COMMENT_RES) {
    for (const match of text.matchAll(re)) ranges.push([match.index, match.index + match[0].length])
  }
  return ranges
}

const inRanges = (index, ranges) => ranges.some(([start, end]) => index >= start && index < end)

// 目标片段的起止位置（不含两侧空白），这样改写时不会动到作者写的空格。
function trimmedSpan(base, segment) {
  const lead = segment.length - segment.trimStart().length
  const trail = segment.length - segment.trimEnd().length
  return { targetStart: base + lead, targetEnd: base + segment.length - trail, target: segment.trim() }
}

// 解析一处链接；无法确定目标时返回 null（宁可不改，也不猜测）。
function parseLink(matchStart, inner) {
  const base = matchStart + 2
  if (inner.includes('][')) return null
  const pipes = inner.split('|').length - 1
  if (pipes > 1) return null
  if (pipes === 1) {
    const index = inner.indexOf('|')
    return trimmedSpan(base + index + 1, inner.slice(index + 1))
  }
  const left = inner.split('<-').length - 1
  const right = inner.split('->').length - 1
  if (left > 0 && right > 0) return null
  if (left > 1 || right > 1) return null
  if (left === 1) {
    const index = inner.indexOf('<-')
    return trimmedSpan(base, inner.slice(0, index))
  }
  if (right === 1) {
    const index = inner.indexOf('->')
    return trimmedSpan(base + index + 2, inner.slice(index + 2))
  }
  return trimmedSpan(base, inner)
}

// 段落正文里所有可以安全改写的静态链接。
export function parseStaticLinks(text) {
  const source = typeof text === 'string' ? text : ''
  const ranges = commentRanges(source)
  const links = []
  for (const match of source.matchAll(LINK_RE)) {
    if (inRanges(match.index, ranges)) continue
    const parsed = parseLink(match.index, match[1])
    if (!parsed) continue
    links.push({ start: match.index, end: match.index + match[0].length, ...parsed })
  }
  return links
}

// 重命名计划：只列出目标完全等于旧名称的静态链接，供界面预览。
export function planRename(story, pid, newName) {
  const passages = story && Array.isArray(story.passage) ? story.passage : []
  const target = passages.find((passage) => String(passage.pid) === String(pid))
  if (!target) return { ok: false, error: 'not_found', changes: [] }
  const name = String(newName == null ? '' : newName).trim()
  if (name.length === 0) return { ok: false, error: 'empty', changes: [] }
  if (name === target.name) return { ok: false, error: 'same', changes: [] }
  if (passages.some((passage) => passage !== target && passage.name === name)) return { ok: false, error: 'exists', changes: [] }
  const changes = []
  for (const passage of passages) {
    for (const link of parseStaticLinks(passage.data)) {
      if (link.target !== target.name) continue
      changes.push({
        pid: String(passage.pid),
        name: passage.name,
        start: link.targetStart,
        end: link.targetEnd,
        before: passage.data.slice(link.targetStart, link.targetEnd),
        after: name,
        snippet: passage.data.slice(link.start, link.end)
      })
    }
  }
  return { ok: true, name, changes }
}

// 执行重命名。updateLinks 为 false 时只改名称，不动任何正文。
export function applyRename(story, pid, newName, options = {}) {
  const plan = planRename(story, pid, newName)
  if (!plan.ok) return plan
  const updateLinks = options.updateLinks !== false
  const passages = story.passage
  if (updateLinks) {
    const byPid = new Map()
    for (const change of plan.changes) {
      if (!byPid.has(change.pid)) byPid.set(change.pid, [])
      byPid.get(change.pid).push(change)
    }
    for (const [changePid, list] of byPid) {
      const passage = passages.find((item) => String(item.pid) === changePid)
      if (!passage) continue
      let data = passage.data
      // 从后往前替换，保证前面的偏移量不失效
      for (const change of list.slice().sort((a, b) => b.start - a.start)) {
        data = data.slice(0, change.start) + change.after + data.slice(change.end)
      }
      passage.data = data
    }
  }
  const target = passages.find((passage) => String(passage.pid) === String(pid))
  target.name = plan.name
  return { ok: true, name: plan.name, updated: updateLinks ? plan.changes.length : 0, changes: plan.changes }
}

// 入站与出站链接（静态链接）。出站里找不到的段落记在 broken。
export function passageLinks(story, pid) {
  const passages = story && Array.isArray(story.passage) ? story.passage : []
  const target = passages.find((passage) => String(passage.pid) === String(pid))
  const byName = new Map(passages.map((passage) => [passage.name, passage]))
  if (!target) return { inbound: [], outbound: [], broken: [] }
  const analysis = analyzePassageLinks(story)
  const info = analysis.byPid.get(String(pid)) || { outbound: [], broken: [] }
  const inbound = []
  for (const passage of passages) {
    const other = analysis.byPid.get(String(passage.pid))
    if (other && other.outbound.includes(target.name)) inbound.push({ pid: String(passage.pid), name: passage.name })
  }
  return {
    inbound,
    outbound: info.outbound.map((name) => (byName.has(name) ? { pid: String(byName.get(name).pid), name } : { pid: '', name })),
    broken: info.broken.map((name) => ({ name }))
  }
}

// 孤立段落：没有静态入站链接，也不是起始段落。只用于提示，不会自动删除。
export function orphanPassages(story) {
  const passages = story && Array.isArray(story.passage) ? story.passage : []
  const analysis = analyzePassageLinks(story)
  const byName = new Map(passages.map((passage) => [passage.name, passage]))
  const startPid = story ? String(story.startNode) : ''
  const linked = new Set()
  for (const passage of passages) {
    const info = analysis.byPid.get(String(passage.pid))
    if (!info) continue
    for (const name of info.outbound) {
      const target = byName.get(name)
      if (target) linked.add(String(target.pid))
    }
  }
  return passages
    .filter((passage) => String(passage.pid) !== startPid && !linked.has(String(passage.pid)))
    .map((passage) => ({ pid: String(passage.pid), name: passage.name }))
}

// 复制段落：名称不与已有段落冲突，编号取最小空缺，编辑器元数据一并复制。
export function copyPassage(story, pid, suffix = '副本') {
  const passages = story && Array.isArray(story.passage) ? story.passage : []
  const source = passages.find((passage) => String(passage.pid) === String(pid))
  if (!source) return null
  const names = new Set(passages.map((passage) => passage.name))
  let name = source.name + ' ' + suffix
  let counter = 2
  while (names.has(name)) {
    name = source.name + ' ' + suffix + ' ' + counter
    counter++
  }
  const copy = { ...source, name, pid: nextPid(passages) }
  passages.push(copy)
  return copy
}