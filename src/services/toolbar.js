// 快捷输入工具栏的条目与配置规范化。
// 条目分三类：panel（打开面板）、command（执行编辑器命令）、snippet（自定义按钮，直接插入片段）。

export const TOOLBAR_ITEMS = [
  { id: 'link', kind: 'panel' },
  { id: 'variable', kind: 'panel' },
  { id: 'condition', kind: 'panel' },
  { id: 'macro', kind: 'panel' },
  { id: 'check', kind: 'panel' },
  { id: 'template', kind: 'panel' },
  { id: 'undo', kind: 'command' },
  { id: 'redo', kind: 'command' },
  { id: 'indent', kind: 'command' },
  { id: 'outdent', kind: 'command' },
  { id: 'search', kind: 'command' }
]

export const DEFAULT_TOOLBAR = {
  order: TOOLBAR_ITEMS.map((item) => item.id),
  hidden: [],
  custom: []
}

const BUILTIN_IDS = TOOLBAR_ITEMS.map((item) => item.id)
const LABEL_LIMIT = 6

export function isCustomId(id) {
  return typeof id === 'string' && id.startsWith('custom:')
}

export function normalizeToolbar(value) {
  const source = value && typeof value === 'object' ? value : {}
  const custom = []
  for (const item of Array.isArray(source.custom) ? source.custom : []) {
    if (!item || typeof item !== 'object') continue
    const id = String(item.id || '')
    const label = String(item.label || '').trim().slice(0, LABEL_LIMIT)
    const template = String(item.template || '')
    if (!isCustomId(id) || !label || !template) continue
    custom.push({ id, label, template })
  }
  const known = new Set([...BUILTIN_IDS, ...custom.map((item) => item.id)])
  const order = []
  for (const id of Array.isArray(source.order) ? source.order : []) {
    if (known.has(id) && !order.includes(id)) order.push(id)
  }
  for (const id of [...BUILTIN_IDS, ...custom.map((item) => item.id)]) {
    if (!order.includes(id)) order.push(id)
  }
  const hidden = [...new Set((Array.isArray(source.hidden) ? source.hidden : []).filter((id) => known.has(id)))]
  return { order, hidden, custom }
}

// 当前应显示的条目（按顺序），附带种类与自定义内容。
export function visibleToolbarItems(toolbar) {
  const normalized = normalizeToolbar(toolbar)
  const byId = new Map(TOOLBAR_ITEMS.map((item) => [item.id, item]))
  const customById = new Map(normalized.custom.map((item) => [item.id, item]))
  return normalized.order
    .filter((id) => !normalized.hidden.includes(id))
    .map((id) => {
      if (customById.has(id)) {
        const item = customById.get(id)
        return { id, kind: 'snippet', label: item.label, template: item.template }
      }
      const builtin = byId.get(id)
      return builtin ? { ...builtin } : null
    })
    .filter(Boolean)
}
