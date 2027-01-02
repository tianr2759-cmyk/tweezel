// 段落内部逻辑的只读结构分析（纯函数）。
// 识别 if / elseif / else、自定义检定宏与成功失败分支、AND 与 OR 组合条件、嵌套条件与剧情选项。
// 无法识别的宏与 JavaScript 只显示原始代码并标记分析限制；不做任何代码转换，也不改写正文。

import { tokenize, findMacroBlocks } from './sugarCube.js'

const STRUCTURAL_BLOCKS = new Set(['silently', 'nobr', 'capture', 'for', 'repeat', 'while', 'do', 'timed', 'switch'])
const OPTION_MACROS = new Set(['link', 'button'])
const JS_MACROS = new Set(['script', 'run', 'set'])
const ELSE_TAGS = new Set(['elseif', 'else'])
const SWITCH_TAGS = new Set(['case', 'default'])
// 不改变控制流的标准宏：显示为普通宏，不标记限制。
const SIMPLE_MACROS = new Set([
  'print', '=', '-', 'include', 'display', 'goto', 'back', 'return', 'textbox', 'radio', 'checkbox', 'textarea', 'select',
  'addclass', 'removeclass', 'toggleclass', 'copy', 'append', 'prepend', 'replace', 'remove', 'clear',
  'forward', 'backward', 'restart', 'audio', 'video', 'cache', 'uncache', 'remember', 'forget',
  'type', 'random', 'either', 'number', 'currency', 'uppercase', 'lowercase', 'capitalize', 'trim',
  'words', 'pluralize', 'singularize', 'first', 'last', 'rest', 'min', 'max', 'abs', 'ceil', 'floor',
  'round', 'trunc', 'clamp', 'lerp', 'sqrt', 'sin', 'cos', 'tan'
])

// 从 <<failure>> 这样的分支标签里取出宏名。
export function macroNameOfTag(tag) {
  const match = /^<<\/?([A-Za-z_]\w*)/.exec(String(tag == null ? '' : tag).trim())
  return match ? match[1] : null
}

function lineStarts(text) {
  const starts = [0]
  for (let i = 0; i < text.length; i++) {
    if (text.charCodeAt(i) === 10) starts.push(i + 1)
  }
  return starts
}

function lineOf(starts, index) {
  let low = 0
  let high = starts.length - 1
  while (low < high) {
    const mid = (low + high + 1) >> 1
    if (starts[mid] <= index) low = mid
    else high = mid - 1
  }
  return low + 1
}

// 把条件按顶层的 and / or / && / || 拆开。不判断优先级，只按出现顺序保留连接词。
export function splitCondition(raw) {
  const text = String(raw == null ? '' : raw)
  const segments = []
  const operators = []
  let depth = 0
  let quote = ''
  let current = ''
  let i = 0
  const flush = () => {
    segments.push(current.trim())
    current = ''
  }
  while (i < text.length) {
    const ch = text[i]
    if (quote) {
      current += ch
      if (ch === quote) quote = ''
      i++
      continue
    }
    if (ch === '"' || ch === "'") {
      quote = ch
      current += ch
      i++
      continue
    }
    if (ch === '(' || ch === '[') {
      depth++
      current += ch
      i++
      continue
    }
    if (ch === ')' || ch === ']') {
      depth = Math.max(0, depth - 1)
      current += ch
      i++
      continue
    }
    if (depth === 0) {
      const two = text.slice(i, i + 2)
      if (two === '&&' || two === '||') {
        flush()
        operators.push(two === '&&' ? 'and' : 'or')
        i += 2
        continue
      }
      const word = /^[A-Za-z_]\w*/.exec(text.slice(i))
      if (word && (word[0] === 'and' || word[0] === 'or')) {
        const before = i > 0 ? text[i - 1] : ' '
        const after = text[i + word[0].length] || ' '
        if (/\s/.test(before) && /\s/.test(after)) {
          flush()
          operators.push(word[0])
          i += word[0].length
          continue
        }
      }
    }
    current += ch
    i++
  }
  flush()
  const parts = []
  for (let index = 0; index < segments.length; index++) {
    if (segments[index] === '') continue
    parts.push({ raw: segments[index], connector: index < operators.length ? operators[index] : null })
  }
  return parts.length > 0 ? parts : [{ raw: text.trim(), connector: null }]
}

function makeCondition(raw) {
  const parts = splitCondition(raw)
  const operators = new Set(parts.map((part) => part.connector).filter(Boolean))
  return { raw: String(raw == null ? '' : raw).trim(), parts, mixed: operators.size > 1 }
}

function linkTargetOf(raw) {
  const inner = raw.slice(2, -2)
  if (inner.includes('][')) return null
  const parts = inner.split('|')
  if (parts.length >= 2) return parts[parts.length - 1].trim()
  if (inner.includes('<-')) return inner.split('<-')[0].trim()
  if (inner.includes('->')) return inner.split('->')[1].trim()
  return inner.trim()
}

function optionTarget(args) {
  const quoted = [...String(args || '').matchAll(/"([^"]*)"|'([^']*)'/g)].map((match) => (match[1] !== undefined ? match[1] : match[2]))
  if (quoted.length >= 2) return quoted[1]
  if (quoted.length === 1) return quoted[0]
  return null
}

function countNodes(node) {
  let total = 0
  for (const child of node.children || []) {
    total += 1 + countNodes(child)
    for (const branch of child.branches || []) total += countNodes(branch)
  }
  return total
}

// 返回 { root, limits, counts }。root.children 是段落顶层的节点；每个节点带 from / to / line。
export function analyzePassageLogic(text, options = {}) {
  const source = typeof text === 'string' ? text : ''
  const checkMacro = options.checkMacro || 'check'
  const branchTags = new Set((options.branchTags || ['failure', 'critical', 'fumble']).map((tag) => macroNameOfTag(tag) || String(tag)))
  const starts = lineStarts(source)
  const tokens = tokenize(source)
  const pairByOpen = new Map(findMacroBlocks(source).map((pair) => [pair.openFrom, pair]))
  const branchTokens = tokens.filter((token) => token.type === 'macro' && branchTags.has(token.name))
  const limits = []
  const root = { type: 'root', children: [] }
  const stack = [{ item: null, container: root.children, name: null, branches: null }]

  const current = () => stack[stack.length - 1]
  const append = (child) => current().container.push(child)
  const makeNode = (type, from, to, extra) => ({ type, from, to, line: lineOf(starts, from), ...extra })

  let pendingFrom = -1
  let pendingTo = -1
  const flushText = () => {
    if (pendingFrom === -1) return
    const from = pendingFrom
    const to = pendingTo
    pendingFrom = -1
    pendingTo = -1
    const content = source.slice(from, to)
    if (content.trim() === '') return
    append(makeNode('text', from, to, { text: content.trim() }))
  }

  const startBranch = (kind, token, raw, cond) => {
    const frame = current()
    if (!frame.branches) {
      limits.push({ from: token.from, to: token.to, reason: 'branch_without_open' })
      append(makeNode('unknown', token.from, token.to, { raw, macro: token.name, args: '', children: [], reason: 'branch_without_open' }))
      return
    }
    const last = frame.branches[frame.branches.length - 1]
    if (last) last.to = token.from
    const branch = { kind, from: token.from, to: token.to, raw, condition: cond, line: lineOf(starts, token.from), children: [] }
    frame.branches.push(branch)
    frame.container = branch.children
  }

  // 只有按约定必须闭合的宏（if、检定、结构块、script）在缺少闭合标签时才标记未闭合；
  // 普通自闭合宏没有闭合标签是正常的。
  const openBlock = (item, token, pair, branches, requiresClose = false) => {
    if (pair) {
      stack.push({ item, container: branches ? branches[branches.length - 1].children : item.children, name: token.name, branches: branches || null })
    } else if (requiresClose) {
      limits.push({ from: token.from, to: token.to, reason: 'unclosed' })
    }
  }

  for (const token of tokens) {
    const raw = source.slice(token.from, token.to)

    if (token.type === 'macro') {
      flushText()
      const name = token.name
      const args = source.slice(token.from + 2 + name.length, token.to - 2).trim()
      const pair = pairByOpen.get(token.from)
      const to = pair ? pair.closeTo : token.to

      if (ELSE_TAGS.has(name)) {
        startBranch(name, token, raw, name === 'elseif' ? makeCondition(args) : null)
        continue
      }
      if (branchTags.has(name) || SWITCH_TAGS.has(name)) {
        startBranch(name, token, raw, name === 'case' ? makeCondition(args) : null)
        continue
      }
      if (name === 'if') {
        const cond = makeCondition(args)
        const branches = [{ kind: 'if', from: token.from, to: pair ? pair.closeFrom : token.to, raw, condition: cond, line: lineOf(starts, token.from), children: [] }]
        const item = makeNode('if', token.from, to, { raw, condition: cond, branches, children: [] })
        append(item)
        openBlock(item, token, pair, branches, true)
        continue
      }
      if (OPTION_MACROS.has(name)) {
        const item = makeNode('option', token.from, to, { raw, macro: name, args, target: optionTarget(args), children: [] })
        append(item)
        openBlock(item, token, pair, null)
        continue
      }
      if (JS_MACROS.has(name)) {
        const item = makeNode('javascript', token.from, to, { raw, macro: name, args, children: [] })
        append(item)
        limits.push({ from: token.from, to, reason: 'javascript' })
        openBlock(item, token, pair, null, name === 'script')
        continue
      }
      if (STRUCTURAL_BLOCKS.has(name)) {
        const branches = name === 'switch' ? [{ kind: 'body', from: token.from, to: pair ? pair.closeFrom : token.to, raw, condition: null, line: lineOf(starts, token.from), children: [] }] : null
        const item = makeNode('block', token.from, to, { raw, macro: name, args, branches, children: [] })
        append(item)
        openBlock(item, token, pair, branches, true)
        continue
      }
      const isCheck = name === checkMacro
      const hasBranches = !!pair && branchTokens.some((item) => item.from >= pair.bodyFrom && item.to <= pair.bodyTo)
      if (isCheck || hasBranches) {
        const branches = [{ kind: isCheck ? 'success' : 'body', from: token.from, to: pair ? pair.closeFrom : token.to, raw, condition: null, line: lineOf(starts, token.from), children: [] }]
        const item = makeNode('check', token.from, to, { raw, macro: name, args, branches, children: [] })
        append(item)
        openBlock(item, token, pair, branches, true)
        continue
      }
      if (SIMPLE_MACROS.has(name)) {
        const item = makeNode('macro', token.from, to, { raw, macro: name, args, children: [] })
        append(item)
        openBlock(item, token, pair, null)
        continue
      }
      const item = makeNode('unknown', token.from, to, { raw, macro: name, args, children: [] })
      append(item)
      limits.push({ from: token.from, to, reason: 'unknown_macro' })
      openBlock(item, token, pair, null)
      continue
    }

    if (token.type === 'macroClose') {
      flushText()
      const frame = current()
      if (frame.item && frame.name === token.name) {
        frame.item.to = token.to
        if (frame.branches) {
          const last = frame.branches[frame.branches.length - 1]
          if (last) last.to = token.from
        }
        stack.pop()
      } else {
        limits.push({ from: token.from, to: token.to, reason: 'unmatched_close' })
        append(makeNode('unknown', token.from, token.to, { raw, macro: token.name, args: '', children: [], reason: 'unmatched_close' }))
      }
      continue
    }

    if (token.type === 'link') {
      flushText()
      append(makeNode('option', token.from, token.to, { raw, macro: '', args: '', target: linkTargetOf(raw), children: [] }))
      continue
    }

    if (token.type === 'comment') continue

    if (pendingFrom === -1) pendingFrom = token.from
    pendingTo = token.to
  }

  flushText()
  return { root, limits, counts: { nodes: countNodes(root), limits: limits.length } }
}