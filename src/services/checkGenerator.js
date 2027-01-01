// 检定代码生成（纯函数）。
// 生成的是普通 SugarCube 文本，作者可以继续手工编辑。
// 编辑器不执行检定，也不假设任何游戏规则：宏名、参数顺序、分支标签、结果保存位置都是可修改的模板。

export const BRANCH_KEYS = ['success', 'failure', 'critical', 'fumble']

export const DEFAULT_CHECK_CONFIG = {
  macro: 'check',
  open: '<<{macro} "{attr}" {difficulty} "{id}">>',
  close: '<</{macro}>>',
  branchTags: { failure: '<<failure>>', critical: '<<critical>>', fumble: '<<fumble>>' },
  resultExpr: '$checks.{id}.success',
  ifOpen: '<<if {condition}>>',
  elseTag: '<<else>>',
  ifClose: '<</if>>',
  and: '{a} and {b}',
  or: '{a} or {b}',
  indent: '  '
}

const fill = (template, values) =>
  String(template).replace(/\{(\w+)\}/g, (match, key) => (Object.prototype.hasOwnProperty.call(values, key) ? String(values[key]) : match))

export function normalizeConfig(config) {
  return {
    ...DEFAULT_CHECK_CONFIG,
    ...(config || {}),
    branchTags: { ...DEFAULT_CHECK_CONFIG.branchTags, ...((config && config.branchTags) || {}) }
  }
}

const isEmptyBlock = (block) =>
  !block || (String(block.text || '').trim() === '' && (!block.children || block.children.length === 0))

function renderBlock(block, config, depth) {
  const pad = config.indent.repeat(depth)
  const lines = []
  const text = String((block && block.text) || '')
  if (text.length > 0) {
    for (const line of text.split('\n')) lines.push(line.length > 0 ? pad + line : '')
  }
  for (const child of (block && block.children) || []) lines.push(...renderNode(child, config, depth))
  return lines
}

// 节点：{ attr, difficulty, id, success: Block, failure: Block, critical?: Block, fumble?: Block }
// Block：{ text: string, children: Node[] }
function renderNode(node, config, depth) {
  const pad = config.indent.repeat(depth)
  const open = fill(config.open, {
    macro: config.macro,
    attr: node.attr == null ? '' : node.attr,
    difficulty: node.difficulty == null ? '' : node.difficulty,
    id: node.id == null ? '' : node.id
  })
  const close = fill(config.close, { macro: config.macro })
  const extra = BRANCH_KEYS.filter((key) => key !== 'success' && !isEmptyBlock(node[key]))
  // 没有任何分支内容时生成单行空检定（复合检定用）
  if (isEmptyBlock(node.success) && extra.length === 0) return [pad + open + close]
  const lines = [pad + open]
  lines.push(...renderBlock(node.success, config, depth + 1))
  for (const key of extra) {
    lines.push(pad + (config.branchTags[key] || '<<' + key + '>>'))
    lines.push(...renderBlock(node[key], config, depth + 1))
  }
  lines.push(pad + close)
  return lines
}

export function generateCheck(node, config) {
  return renderNode(node, normalizeConfig(config), 0).join('\n')
}

export function buildCondition(checks, logic, config, customExpr) {
  const cfg = normalizeConfig(config)
  if (logic === 'custom') return String(customExpr || '').trim()
  const exprs = (checks || []).map((check) => fill(cfg.resultExpr, { id: check.id }))
  if (exprs.length === 0) return ''
  if (exprs.length === 1) return exprs[0]
  const template = logic === 'and' ? cfg.and : cfg.or
  return exprs.reduce((a, b) => fill(template, { a, b }))
}

// 复合检定：{ checks: [{ attr, difficulty, id }], logic: 'and' | 'or' | 'custom', customExpr, success: Block, failure: Block }
export function generateCompound(compound, config) {
  const cfg = normalizeConfig(config)
  const checks = (compound && compound.checks) || []
  const condition = buildCondition(checks, compound.logic, cfg, compound.customExpr)
  if (!condition) throw new Error('compound_condition_empty')
  const lines = []
  for (const check of checks) lines.push(...renderNode({ ...check, success: null, failure: null }, cfg, 0))
  lines.push(fill(cfg.ifOpen, { condition }))
  lines.push(...renderBlock(compound.success, cfg, 1))
  if (!isEmptyBlock(compound.failure)) {
    lines.push(cfg.elseTag)
    lines.push(...renderBlock(compound.failure, cfg, 1))
  }
  lines.push(cfg.ifClose)
  return lines.join('\n')
}

// 校验：返回缺失项的代码，供界面翻译。
export function validateTarget(target) {
  const missing = []
  if (!target) return ['target']
  if (Array.isArray(target.checks)) {
    if (target.checks.length === 0) missing.push('checks')
    target.checks.forEach((check, index) => {
      if (!String(check.attr || '').trim()) missing.push('attr:' + index)
      if (!String(check.id || '').trim()) missing.push('id:' + index)
      if (!String(check.difficulty == null ? '' : check.difficulty).trim()) missing.push('difficulty:' + index)
    })
    if (target.logic === 'custom' && !String(target.customExpr || '').trim()) missing.push('customExpr')
  } else {
    if (!String(target.attr || '').trim()) missing.push('attr')
    if (!String(target.id || '').trim()) missing.push('id')
    if (!String(target.difficulty == null ? '' : target.difficulty).trim()) missing.push('difficulty')
  }
  return missing
}

function walkNode(node, visit) {
  if (!node) return
  visit(node)
  for (const key of BRANCH_KEYS) {
    const block = node[key]
    if (block && block.children) block.children.forEach((child) => walkNode(child, visit))
  }
}

// 收集一个检定或复合检定中的全部编号（含各层嵌套）。
export function collectCheckIds(target) {
  const ids = []
  if (!target) return ids
  if (Array.isArray(target.checks)) {
    for (const check of target.checks) if (check.id) ids.push(String(check.id))
    for (const block of [target.success, target.failure]) {
      if (block && block.children) block.children.forEach((child) => walkNode(child, (node) => { if (node.id) ids.push(String(node.id)) }))
    }
  } else {
    walkNode(target, (node) => { if (node.id) ids.push(String(node.id)) })
  }
  return ids
}

// 新编号与工程中已有编号之间的重复项。
export function findDuplicateIds(ids, existing = []) {
  const seen = new Set()
  const duplicates = []
  for (const id of [...existing, ...ids].map(String)) {
    if (seen.has(id) && !duplicates.includes(id)) duplicates.push(id)
    seen.add(id)
  }
  return duplicates
}

const escapeRegExp = (value) => String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

// 按开标签模板构造匹配正则；模板中没有 {id} 时返回 null（无法检测编号）。
export function buildOpenTagPattern(config) {
  const cfg = normalizeConfig(config)
  if (!cfg.open.includes('{id}')) return null
  let pattern = ''
  let group = 0
  let idGroup = 0
  for (const part of cfg.open.split(/(\{(?:macro|attr|difficulty|id)\})/)) {
    if (part === '{macro}') pattern += escapeRegExp(cfg.macro)
    else if (part === '{attr}') pattern += '[^"]*'
    else if (part === '{difficulty}') pattern += '[^"\\s>]+'
    else if (part === '{id}') {
      group++
      idGroup = group
      pattern += '([^"\\s>]+)'
    } else if (part) pattern += escapeRegExp(part)
  }
  return { regex: new RegExp(pattern, 'g'), idGroup }
}

// 从已有文本中提取检定编号（用于重复编号检测）。
export function extractCheckIds(text, config) {
  const built = buildOpenTagPattern(config)
  if (!built || typeof text !== 'string') return []
  const ids = []
  for (const match of text.matchAll(built.regex)) {
    const id = match[built.idGroup]
    if (id && !ids.includes(id)) ids.push(id)
  }
  return ids
}

// 只做字符串层面的核对：工程脚本里是否出现该宏的定义。
// 这不能证明参数顺序或结果结构，界面上必须说明这一点。
export function inspectMacroDefinition(script, macroName) {
  const name = String(macroName || '')
  if (!name || typeof script !== 'string') return { defined: false, via: null }
  const escaped = escapeRegExp(name)
  if (new RegExp('Macro\\.add\\(\\s*[\'"`]?' + escaped + '[\'"`]?\\s*[,)]').test(script)) return { defined: true, via: 'Macro.add' }
  if (new RegExp('<<widget\\s+[\'"]?' + escaped + '[\'"]?\\s*>>').test(script)) return { defined: true, via: 'widget' }
  return { defined: false, via: null }
}