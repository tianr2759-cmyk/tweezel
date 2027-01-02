// 物品数据的生成与导出（纯函数）。
// 只在作者明确操作时调用：结果用于复制或下载，不会写入工程，也不会覆盖作者已有的物品数据库。

import { ITEM_FIELDS } from './model.js'

const IDENTIFIER = /^[A-Za-z_$][A-Za-z0-9_$]*$/
const DEFAULT_VARIABLE = '$items'

export function isValidVariableName(name) {
  return IDENTIFIER.test(String(name == null ? '' : name).trim())
}

function exportSettings(config) {
  const source = config && typeof config === 'object' ? config : {}
  const exportRaw = source.export && typeof source.export === 'object' ? source.export : {}
  const fields = Array.isArray(exportRaw.fields) ? exportRaw.fields.filter((field) => ITEM_FIELDS.includes(field)) : ITEM_FIELDS.slice()
  return {
    shape: exportRaw.shape === 'array' ? 'array' : 'object',
    fields,
    attributes: Array.isArray(source.attributes) ? source.attributes : [],
    variable: typeof exportRaw.variable === 'string' && exportRaw.variable.trim() ? exportRaw.variable.trim() : DEFAULT_VARIABLE,
    numeric: exportRaw.numeric === true
  }
}

// 价格与重量在作者开启"按数字导出"时转成数字；无法解析为数字时保留文本。
function toNumberOrText(value) {
  const text = String(value).trim()
  if (text === '') return ''
  const number = Number(text)
  return Number.isFinite(number) ? number : text
}

function itemData(item, settings) {
  const data = {}
  for (const field of settings.fields) {
    const value = item[field]
    if (typeof value !== 'string' || value === '') continue
    data[field] = settings.numeric && (field === 'price' || field === 'weight') ? toNumberOrText(value) : value
  }
  const attrs = item.attrs && typeof item.attrs === 'object' ? item.attrs : {}
  for (const attribute of settings.attributes) {
    if (!attribute || typeof attribute.key !== 'string') continue
    const value = attrs[attribute.key]
    if (typeof value !== 'string' || value === '') continue
    data[attribute.key] = value
  }
  return data
}

// 按配置把物品整理成数据：对象（按唯一标识）或数组（每项带 id）。
export function itemsToData(items, config) {
  const settings = exportSettings(config)
  const list = Array.isArray(items) ? items : []
  if (settings.shape === 'array') {
    return list.map((item) => ({ id: item.key || item.id, ...itemData(item, settings) }))
  }
  const out = {}
  for (const item of list) {
    const id = item.key || item.id
    if (id) out[id] = itemData(item, settings)
  }
  return out
}

export function buildItemsJson(items, config) {
  return JSON.stringify(itemsToData(items, config), null, 2)
}

// 变量名不是合法标识符时退回 $items，避免生成无法执行的代码。
export function resolveVariable(config) {
  const variable = exportSettings(config).variable
  return isValidVariableName(variable) ? variable : DEFAULT_VARIABLE
}

export function buildItemsJavaScript(items, config) {
  return 'const ' + resolveVariable(config) + ' = ' + JSON.stringify(itemsToData(items, config), null, 2) + '\n'
}

// SugarCube 初始化语句。作者自行决定放进哪个段落（通常是 StoryInit），编辑器不会代为写入。
export function buildSugarCubeInit(items, config) {
  return '<<set ' + resolveVariable(config) + ' to ' + JSON.stringify(itemsToData(items, config), null, 2) + '>>\n'
}