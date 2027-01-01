// 内置代码片段、常用 SugarCube 宏与示例组件模板。
// 两种占位符写法：
//   #{1:默认值}       CodeMirror 原生写法（内置片段使用）
//   #{名称:默认值}     模板与自定义按钮使用，插入前由 toCodemirrorSnippet 转换
// @selection@ 表示"选中的文本"。
// 这里只生成普通 SugarCube 文本，宏是否存在、参数含义、运行规则都由作者的工程决定。

export const SELECTION_TOKEN = '@selection@'

const FIELD = /[#$]\{(?:(\d+)(?::([^}]*))?|((?:\\[{}]|[^}])*))\}/g
const unescapeBraces = (value) => value.replace(/\\[{}]/g, (m) => m[1])
const escapeBraces = (value) => value.replace(/[{}]/g, (brace) => '\\' + brace)

// 把一个占位符拆成 { name, default }。
function readField(seq, numberedDefault, plain) {
  if (seq) return { name: seq, default: numberedDefault || '' }
  const raw = unescapeBraces(plain || '')
  const colon = raw.indexOf(':')
  return colon === -1 ? { name: raw, default: '' } : { name: raw.slice(0, colon), default: raw.slice(colon + 1) }
}

export const BUILTIN_SNIPPETS = {
  link: '[[#{1:段落名称}]]',
  linkText: '[[#{1:显示文本}|#{2:段落名称}]]',
  if: '<<if #{1:$condition}>>\n@selection@\n<</if>>',
  elseif: '<<elseif #{1:$condition}>>\n@selection@',
  else: '<<else>>\n@selection@',
  endif: '<</if>>',
  set: '<<set #{1:$variable} to #{2:值}>>',
  print: '<<= #{1:$variable}>>',
  linkMacro: '<<link "#{1:显示文本}">>\n@selection@\n<</link>>',
  goto: '<<goto "#{1:段落名称}">>',
  include: '<<include "#{1:段落名称}">>',
  for: '<<for #{1:$i} range #{2:0} to #{3:10}>>\n@selection@\n<</for>>',
  capture: '<<capture #{1:$captured}>>\n@selection@\n<</capture>>',
  silently: '<<silently>>\n@selection@\n<</silently>>',
  nobr: '<<nobr>>@selection@<</nobr>>',
  run: '<<run #{1:代码}>>',
  script: '<<script>>\n@selection@\n<</script>>',
  widget: '<<widget "#{1:名称}">>\n@selection@\n<</widget>>',
  timed: '<<timed #{1:1s}>>\n@selection@\n<</timed>>',
  replace: '<<replace "#{1:#id}">>\n@selection@\n<</replace>>',
  append: '<<append "#{1:#id}">>\n@selection@\n<</append>>',
  prepend: '<<prepend "#{1:#id}">>\n@selection@\n<</prepend>>',
  remove: '<<remove "#{1:#id}">>',
  textinput: '<<textinput "#{1:$name}" #{2:默认值}>>',
  radiobutton: '<<radiobutton "#{1:$choice}" "#{2:选项值}" checked>>',
  checkbox: '<<checkbox "#{1:$flag}" "#{2:值}" true false>>'
}

export const CONDITION_LIST = ['if', 'elseif', 'else', 'endif']

// 常用 SugarCube 2 宏。desc 为国际化键。
export const MACRO_LIST = [
  { id: 'set', desc: 'macro.set' },
  { id: 'print', desc: 'macro.print' },
  { id: 'linkMacro', desc: 'macro.link' },
  { id: 'goto', desc: 'macro.goto' },
  { id: 'include', desc: 'macro.include' },
  { id: 'for', desc: 'macro.for' },
  { id: 'capture', desc: 'macro.capture' },
  { id: 'silently', desc: 'macro.silently' },
  { id: 'nobr', desc: 'macro.nobr' },
  { id: 'run', desc: 'macro.run' },
  { id: 'script', desc: 'macro.script' },
  { id: 'widget', desc: 'macro.widget' },
  { id: 'timed', desc: 'macro.timed' },
  { id: 'replace', desc: 'macro.replace' },
  { id: 'append', desc: 'macro.append' },
  { id: 'prepend', desc: 'macro.prepend' },
  { id: 'remove', desc: 'macro.remove' },
  { id: 'textinput', desc: 'macro.textinput' },
  { id: 'radiobutton', desc: 'macro.radiobutton' },
  { id: 'checkbox', desc: 'macro.checkbox' }
]

// 示例组件模板：宏名与参数是占位示例，作者应改成自己工程里的定义。
export const EXAMPLE_TEMPLATES = [
  { id: 'example-add-item', macro: 'addItem', name: { 'zh-CN': '获取物品', en: 'Add item' }, template: '<<addItem "#{物品ID}" #{数量:1}>>' },
  { id: 'example-remove-item', macro: 'removeItem', name: { 'zh-CN': '移除物品', en: 'Remove item' }, template: '<<removeItem "#{物品ID}" #{数量:1}>>' },
  { id: 'example-modify-stat', macro: 'modifyStat', name: { 'zh-CN': '修改属性', en: 'Modify stat' }, template: '<<modifyStat "#{属性名}" #{数值}>>' },
  { id: 'example-add-skill-exp', macro: 'addSkillExp', name: { 'zh-CN': '增加技能经验', en: 'Add skill experience' }, template: '<<addSkillExp "#{技能名}" #{经验值:10}>>' },
  { id: 'example-change-relation', macro: 'changeRelation', name: { 'zh-CN': '修改人物关系', en: 'Change relationship' }, template: '<<changeRelation "#{人物ID}" #{变化值}>>' },
  { id: 'example-add-quest', macro: 'addQuest', name: { 'zh-CN': '添加任务', en: 'Add quest' }, template: '<<addQuest "#{任务ID}">>' },
  { id: 'example-set-quest-stage', macro: 'setQuestStage', name: { 'zh-CN': '更新任务阶段', en: 'Set quest stage' }, template: '<<setQuestStage "#{任务ID}" #{阶段:1}>>' },
  { id: 'example-add-clue', macro: 'addClue', name: { 'zh-CN': '获取线索', en: 'Add clue' }, template: '<<addClue "#{线索ID}">>' },
  { id: 'example-advance-time', macro: 'advanceTime', name: { 'zh-CN': '推进时间', en: 'Advance time' }, template: '<<advanceTime #{分钟:30}>>' },
  { id: 'example-add-status', macro: 'addStatus', name: { 'zh-CN': '添加人物状态', en: 'Add status' }, template: '<<addStatus "#{人物ID}" "#{状态名}">>' },
  { id: 'example-unlock-location', macro: 'unlockLocation', name: { 'zh-CN': '解锁地点', en: 'Unlock location' }, template: '<<unlockLocation "#{地点ID}">>' },
  { id: 'example-change-reputation', macro: 'changeReputation', name: { 'zh-CN': '修改地区声望', en: 'Change reputation' }, template: '<<changeReputation "#{地区ID}" #{变化值}>>' },
  { id: 'example-set-world-state', macro: 'setWorldState', name: { 'zh-CN': '改变世界状态', en: 'Set world state' }, template: '<<setWorldState "#{状态名}" #{值}>>' }
]

// 模板中的占位符（按出现顺序去重）。
export function parseTemplateFields(template) {
  const fields = []
  if (typeof template !== 'string') return fields
  for (const match of template.matchAll(new RegExp(FIELD.source, 'g'))) {
    const field = readField(match[1], match[2], match[3])
    if (!fields.some((existing) => existing.name === field.name)) fields.push(field)
  }
  return fields
}

// 用表单值填充模板。未填写的占位符保持原样，插入后仍可作为占位符填写。
export function fillTemplate(template, values) {
  let remaining = 0
  const text = String(template).replace(new RegExp(FIELD.source, 'g'), (whole, seq, numberedDefault, plain) => {
    const field = readField(seq, numberedDefault, plain)
    const value = values ? values[field.name] : undefined
    if (value === undefined || value === null || String(value) === '') {
      remaining++
      return whole
    }
    return escapeBraces(String(value))
  })
  return { text, remaining }
}

// 转换为 CodeMirror 的片段语法：所有占位符统一为编号形式，占位文本为默认值（没有默认值时用名称）。
// 同名占位符使用同一编号，保持联动。
export function toCodemirrorSnippet(template) {
  const matches = [...String(template).matchAll(new RegExp(FIELD.source, 'g'))]
  let next = 0
  for (const match of matches) if (match[1]) next = Math.max(next, Number(match[1]))
  const order = new Map()
  return String(template).replace(new RegExp(FIELD.source, 'g'), (whole, seq, numberedDefault, plain) => {
    if (seq) return whole
    const field = readField(seq, numberedDefault, plain)
    if (!order.has(field.name)) order.set(field.name, ++next)
    return '#{' + order.get(field.name) + ':' + escapeBraces(field.default || field.name) + '}'
  })
}

// 模板里引用的宏名（第一个 <<name ...>>），用于核对工程里是否已有定义。
export function firstMacroName(template) {
  const match = String(template || '').match(/<<\s*([A-Za-z_][\w-]*)/)
  return match ? match[1] : ''
}
