// 事件的条件代码与事件模板（纯函数）。
// 模板由作者自己定义；只在作者明确点击时把事件资料填进模板，
// 结果用于复制或下载，不会写入工程，也不会改变任何已有的剧情代码。

const FIELDS = {
  name: 'name',
  key: 'key',
  trigger: 'trigger',
  time: 'timeCondition',
  location: 'locationCondition',
  npc: 'npcCondition',
  effects: 'effects'
}

export const TEMPLATE_FIELDS = Object.keys(FIELDS)

// 占位符写法：#{字段}，可选默认值 #{字段:默认值}。无法识别的占位符原样保留。
export function fillTemplate(code, event) {
  const source = event && typeof event === 'object' ? event : {}
  return String(code == null ? '' : code).replace(/#\{([a-zA-Z]+)(?::([^}]*))?\}/g, (match, name, fallback) => {
    const field = FIELDS[name]
    if (!field) return match
    const value = source[field]
    if (typeof value === 'string' && value !== '') return value
    return fallback === undefined ? '' : fallback
  })
}