// 全局变量与宏分析（纯函数，只读）。
// 全部结论来自静态字符串分析：动态 JavaScript、自定义执行逻辑与运行时生成的变量无法识别，
// "疑似未初始化"只是提示，不构成确定性判断。

import { tokenize, findMacroBlocks } from './sugarCube.js'
import { buildOpenTagPattern, normalizeConfig, inspectMacroDefinition } from './checkGenerator.js'
import { macroNameOfTag } from './passageLogic.js'

const WRITE_MACROS = new Set(['set', 'run'])

// SugarCube 2 的标准宏。不在表里、也没有在工程脚本里定义的宏会被标记为"无法识别"，
// 但这张表可能不完整，界面上必须说明。
export const STANDARD_MACROS = new Set([
  'if', 'else', 'elseif', 'for', 'repeat', 'while', 'do', 'switch', 'case', 'default', 'break', 'continue', 'return',
  'silently', 'nobr', 'capture', 'timed', 'widget', 'done',
  'goto', 'back', 'forward', 'restart', 'include', 'display', 'link', 'button',
  'textbox', 'radio', 'checkbox', 'textarea', 'select', 'option', 'optgroup',
  'set', 'run', 'script', 'print', '=', '-',
  'remember', 'forget', 'cache', 'uncache',
  'addclass', 'removeclass', 'toggleclass', 'copy', 'append', 'prepend', 'replace', 'remove', 'clear',
  'audio', 'video',
  'type', 'either', 'random', 'nouns', 'verbs', 'adjectives', 'number', 'currency',
  'uppercase', 'lowercase', 'capitalize', 'trim', 'words', 'pluralize', 'singularize',
  'first', 'last', 'rest', 'min', 'max', 'abs', 'ceil', 'floor', 'round', 'trunc', 'clamp', 'lerp', 'sqrt', 'sin', 'cos', 'tan'
])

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

// 变量后面紧跟赋值运算符（或前面紧跟 ++ / --）时算写入，其余算读取。
function isWrite(text, from, to) {
  if (/^\s*(to\b|=(?!=)|\+=|-=|\*=|\/=|%=|\+\+|--)/.test(text.slice(to, to + 12))) return true
  return /(\+\+|--)\s*$/.test(text.slice(Math.max(0, from - 4), from))
}

// 属性或状态对象的路径，例如 $player.knowledge、$checks.forge_01.success。
function propertyPath(text, to) {
  const match = /^((?:\.[A-Za-z_]\w*)+)/.exec(text.slice(to, to + 80))
  return match ? match[1] : ''
}

// allCode：整段文本都是 JavaScript（工程脚本），此时任何赋值都算写入。
function collect(data, starts, options = {}) {
  const occurrences = []
  const macros = []
  const codeRanges = []
  for (const pair of findMacroBlocks(data)) {
    if (pair.name === 'script') codeRanges.push([pair.bodyFrom, pair.bodyTo])
  }
  const inCode = (index) => options.allCode === true || codeRanges.some(([from, to]) => index >= from && index < to)
  const push = (from, to, type, write) => {
    occurrences.push({
      name: data.slice(from, to),
      kind: type === 'variable' ? 'story' : 'temp',
      mode: write ? 'write' : 'read',
      from,
      to,
      line: lineOf(starts, from),
      property: propertyPath(data, to)
    })
  }
  for (const token of tokenize(data)) {
    if (token.type === 'macro') {
      macros.push({ name: token.name, from: token.from, to: token.to, line: lineOf(starts, token.from) })
      // 宏标签整体是一个 token：参数里的变量需要单独扫描（字符串字面量里的不算）
      const argsFrom = token.from + 2 + token.name.length
      const argsTo = token.to - 2
      const writeContext = WRITE_MACROS.has(token.name)
      for (const inner of tokenize(data.slice(argsFrom, argsTo))) {
        if (inner.type !== 'variable' && inner.type !== 'temp') continue
        const from = argsFrom + inner.from
        const to = argsFrom + inner.to
        push(from, to, inner.type, writeContext && isWrite(data, from, to))
      }
    } else if (token.type === 'variable' || token.type === 'temp') {
      push(token.from, token.to, token.type, inCode(token.from) && isWrite(data, token.from, token.to))
    }
  }
  return { occurrences, macros }
}

export function analyzeVariables(project, options = {}) {
  const config = normalizeConfig(options.checkConfig)
  const passages = project && Array.isArray(project.passage) ? project.passage : []
  const script = project && typeof project.userScript === 'string' ? project.userScript : ''
  const variables = new Map()
  const macros = []
  const checkOccurrences = []

  const ensure = (name, kind) => {
    if (!variables.has(name)) variables.set(name, { name, kind, properties: new Set(), initialized: [], writes: [], reads: [] })
    return variables.get(name)
  }

  for (const passage of passages) {
    const data = typeof passage.data === 'string' ? passage.data : ''
    if (data === '') continue
    const starts = lineStarts(data)
    const isInit = passage.name === 'StoryInit'
    const found = collect(data, starts)
    for (const item of found.occurrences) {
      const entry = ensure(item.name, item.kind)
      if (item.property) entry.properties.add(item.property)
      const location = { pid: String(passage.pid), name: passage.name, line: item.line, from: item.from, to: item.to }
      if (item.mode === 'write') {
        if (isInit) entry.initialized.push(location)
        else entry.writes.push(location)
      } else {
        entry.reads.push(location)
      }
    }
    for (const macro of found.macros) macros.push({ ...macro, pid: String(passage.pid), passage: passage.name })
    const built = buildOpenTagPattern(config)
    if (built) {
      for (const match of data.matchAll(built.regex)) {
        const id = match[built.idGroup]
        if (!id) continue
        checkOccurrences.push({ id, pid: String(passage.pid), name: passage.name, from: match.index, to: match.index + match[0].length, line: lineOf(starts, match.index) })
      }
    }
  }

  // 工程脚本：这里的写入在启动时执行，算作初始化
  const scriptStarts = lineStarts(script)
  if (script !== '') {
    const found = collect(script, scriptStarts, { allCode: true })
    for (const item of found.occurrences) {
      const entry = ensure(item.name, item.kind)
      if (item.property) entry.properties.add(item.property)
      const location = { script: true, name: '工程脚本', line: item.line, from: item.from, to: item.to }
      if (item.mode === 'write') entry.initialized.push(location)
      else entry.reads.push(location)
    }
    for (const macro of found.macros) macros.push({ ...macro, script: true, passage: '工程脚本' })
  }

  // 工程脚本里可静态识别的声明
  const declarations = []
  for (const match of script.matchAll(/(^|[;\n])\s*(?:var|let|const)\s+([A-Za-z_$][\w$]*)/g)) {
    const index = match.index + match[1].length
    declarations.push({ name: match[2], line: lineOf(scriptStarts, index) })
  }

  const list = [...variables.values()]
    .map((entry) => ({
      name: entry.name,
      kind: entry.kind,
      properties: [...entry.properties].sort(),
      initialized: entry.initialized,
      writes: entry.writes,
      reads: entry.reads,
      // 临时变量不跨段落保留，不参与"疑似未初始化"的判断
      uninitialized: entry.kind === 'story' && entry.initialized.length === 0 && entry.writes.length === 0 && entry.reads.length > 0
    }))
    .sort((a, b) => a.name.localeCompare(b.name))

  const byId = new Map()
  for (const item of checkOccurrences) {
    if (!byId.has(item.id)) byId.set(item.id, [])
    byId.get(item.id).push(item)
  }
  const duplicateIds = [...byId.entries()]
    .filter(([, items]) => items.length > 1)
    .map(([id, items]) => ({ id, locations: items }))

  const names = new Set(macros.map((macro) => macro.name))
  const customMacros = [...names].filter((name) => inspectMacroDefinition(script, name).defined).sort()
  const known = new Set([...STANDARD_MACROS, config.macro])
  for (const tag of Object.values(config.branchTags || {})) {
    const name = macroNameOfTag(tag)
    if (name) known.add(name)
  }
  const unknownMacros = [...names]
    .filter((name) => !known.has(name) && !customMacros.includes(name))
    .sort()
    .map((name) => ({ name, locations: macros.filter((macro) => macro.name === name) }))

  return {
    variables: list,
    uninitialized: list.filter((item) => item.uninitialized).map((item) => item.name),
    duplicateIds,
    customMacros,
    unknownMacros,
    declarations,
    counts: {
      variables: list.length,
      uninitialized: list.filter((item) => item.uninitialized).length,
      duplicateIds: duplicateIds.length,
      unknownMacros: unknownMacros.length,
      customMacros: customMacros.length
    }
  }
}