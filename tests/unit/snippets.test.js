// 运行：npm run test:unit
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseTemplateFields, fillTemplate, toCodemirrorSnippet, firstMacroName, BUILTIN_SNIPPETS, MACRO_LIST, CONDITION_LIST, EXAMPLE_TEMPLATES } from '../../src/services/snippets.js'
import { normalizeToolbar, visibleToolbarItems, DEFAULT_TOOLBAR, TOOLBAR_ITEMS } from '../../src/services/toolbar.js'

test('内置片段使用编号占位符', () => {
  for (const [id, template] of Object.entries(BUILTIN_SNIPPETS)) {
    assert.ok(typeof template === 'string' && template.length > 0, id)
    assert.ok(!/\$\{/.test(template), id)
    assert.ok(!/\{[A-Za-z_\u4e00-\u9fa5][^}]*:[^}]*\}/.test(template), id + ' 不应使用命名占位符')
  }
  assert.ok(BUILTIN_SNIPPETS.if.includes('@selection@'))
  assert.ok(!BUILTIN_SNIPPETS.link.includes('@selection@'))
  assert.deepEqual(CONDITION_LIST, ['if', 'elseif', 'else', 'endif'])
  for (const macro of MACRO_LIST) assert.ok(BUILTIN_SNIPPETS[macro.id], macro.id)
  assert.equal(new Set(MACRO_LIST.map((m) => m.id)).size, MACRO_LIST.length)
  assert.deepEqual(toCodemirrorSnippet(BUILTIN_SNIPPETS.link), BUILTIN_SNIPPETS.link)
})

test('示例模板：十三个类别，宏名可提取', () => {
  assert.equal(EXAMPLE_TEMPLATES.length, 13)
  for (const item of EXAMPLE_TEMPLATES) {
    assert.equal(firstMacroName(item.template), item.macro)
    assert.ok(item.name['zh-CN'] && item.name.en)
    assert.ok(parseTemplateFields(item.template).length > 0)
  }
})

test('parseTemplateFields：按出现顺序去重，支持命名默认值、编号与转义', () => {
  assert.deepEqual(parseTemplateFields('<<addItem "#{物品ID}" #{数量:1}>>'), [
    { name: '物品ID', default: '' },
    { name: '数量', default: '1' }
  ])
  assert.deepEqual(parseTemplateFields('a #{x} b #{x:1} c #{y:2}'), [{ name: 'x', default: '' }, { name: 'y', default: '2' }])
  assert.deepEqual(parseTemplateFields('a $#{1:first} b'), [{ name: '1', default: 'first' }])
  assert.deepEqual(parseTemplateFields('无占位符'), [])
  assert.deepEqual(parseTemplateFields(null), [])
})

test('fillTemplate：填写的值替换占位符，未填写的保持占位符', () => {
  const filled = fillTemplate('<<addItem "#{物品ID}" #{数量:1}>>', { 物品ID: 'iron_sword', 数量: 2 })
  assert.equal(filled.text, '<<addItem "iron_sword" 2>>')
  assert.equal(filled.remaining, 0)
  const partial = fillTemplate('<<addItem "#{物品ID}" #{数量:1}>>', { 数量: 3 })
  assert.equal(partial.text, '<<addItem "#{物品ID}" 3>>')
  assert.equal(partial.remaining, 1)
  assert.deepEqual(fillTemplate('x', {}), { text: 'x', remaining: 0 })
})

test('fillTemplate：值里的花括号被转义，不会变成占位符', () => {
  const filled = fillTemplate('#{值}', { 值: 'a{b}c' })
  assert.equal(filled.text, 'a\\{b\\}c')
  assert.equal(filled.remaining, 0)
  assert.deepEqual(parseTemplateFields(filled.text), [])
})

test('toCodemirrorSnippet：命名占位符转为编号，占位文本为默认值或名称', () => {
  assert.equal(toCodemirrorSnippet('<<addItem "#{物品ID}" #{数量:1}>>'), '<<addItem "#{1:物品ID}" #{2:1}>>')
  assert.equal(toCodemirrorSnippet('#{x} … #{x} … #{y}'), '#{1:x} … #{1:x} … #{2:y}')
  assert.equal(toCodemirrorSnippet('#{a:1} #{2:b} #{c}'), '#{3:1} #{2:b} #{4:c}')
  assert.equal(toCodemirrorSnippet('没有占位符'), '没有占位符')
  assert.equal(toCodemirrorSnippet(null), 'null')
})

test('firstMacroName', () => {
  assert.equal(firstMacroName('<<advanceTime 30>>'), 'advanceTime')
  assert.equal(firstMacroName('  <<set $a to 1>>'), 'set')
  assert.equal(firstMacroName('没有宏'), '')
  assert.equal(firstMacroName(null), '')
})

test('工具栏配置：默认包含全部内置条目', () => {
  assert.deepEqual(normalizeToolbar(undefined), DEFAULT_TOOLBAR)
  assert.deepEqual(normalizeToolbar(null), DEFAULT_TOOLBAR)
  assert.equal(visibleToolbarItems(DEFAULT_TOOLBAR).length, TOOLBAR_ITEMS.length)
})

test('工具栏配置：调整顺序、隐藏、恢复', () => {
  const config = normalizeToolbar({ order: ['search', 'undo', 'link', 'ghost'], hidden: ['redo', 'nope', 'redo'] })
  assert.equal(config.order[0], 'search')
  assert.equal(config.order[1], 'undo')
  assert.equal(config.order[2], 'link')
  assert.ok(config.order.includes('redo'))
  assert.ok(!config.order.includes('ghost'))
  assert.deepEqual(config.hidden, ['redo'])
  const visible = visibleToolbarItems(config).map((item) => item.id)
  assert.ok(!visible.includes('redo'))
  assert.equal(visible[0], 'search')
  assert.equal(visible.length, TOOLBAR_ITEMS.length - 1)
  assert.deepEqual(visibleToolbarItems({ order: [], hidden: [] }).map((i) => i.id), DEFAULT_TOOLBAR.order)
})

test('工具栏配置：自定义按钮', () => {
  const config = normalizeToolbar({
    order: ['custom:a', 'link'],
    custom: [
      { id: 'custom:a', label: '物品', template: '<<addItem "#{物品ID}" 1>>' },
      { id: 'bad', label: 'x', template: 'y' },
      { id: 'custom:b', label: '', template: 'z' },
      { id: 'custom:c', label: '太长了的标签文字', template: 'z' },
      null
    ]
  })
  assert.deepEqual(config.custom.map((item) => item.id), ['custom:a', 'custom:c'])
  assert.equal(config.custom[1].label, '太长了的标签')
  assert.equal(config.order[0], 'custom:a')
  const first = visibleToolbarItems(config)[0]
  assert.equal(first.kind, 'snippet')
  assert.equal(first.label, '物品')
  assert.equal(first.template, '<<addItem "#{物品ID}" 1>>')
})
