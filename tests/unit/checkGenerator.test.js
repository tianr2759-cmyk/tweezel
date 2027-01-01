// 运行：npm run test:unit
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  generateCheck, generateCompound, buildCondition, collectCheckIds, findDuplicateIds, extractCheckIds,
  inspectMacroDefinition, validateTarget, DEFAULT_CHECK_CONFIG
} from '../../src/services/checkGenerator.js'

const block = (text, children = []) => ({ text, children })
const node = (attr, difficulty, id, success, failure, extra = {}) => ({ attr, difficulty, id, success, failure, ...extra })

test('单个检定：成功与失败分支', () => {
  const code = generateCheck(node('感知', 9, 'opening_01', block('检定成功的剧情'), block('检定失败的剧情')))
  assert.equal(code, [
    '<<check "感知" 9 "opening_01">>',
    '  检定成功的剧情',
    '<<failure>>',
    '  检定失败的剧情',
    '<</check>>'
  ].join('\n'))
})

test('可选的特殊成功与特殊失败分支按顺序生成', () => {
  const code = generateCheck(node('感知', 9, 'x', block('成功'), block('失败'), { critical: block('大成功'), fumble: block('大失败') }))
  assert.deepEqual(code.split('\n').filter((line) => line.startsWith('<<')), ['<<check "感知" 9 "x">>', '<<failure>>', '<<critical>>', '<<fumble>>', '<</check>>'])
  assert.ok(code.includes('  大成功\n'))
  assert.ok(code.includes('  大失败\n'))
})

test('空的特殊分支不产生标签', () => {
  const code = generateCheck(node('感知', 9, 'x', block('成功'), block('失败'), { critical: block('  '), fumble: null }))
  assert.ok(!code.includes('critical'))
  assert.ok(!code.includes('fumble'))
})

test('三层嵌套：缩进与结构正确', () => {
  const inner = node('力量', 11, 'c', block('内层成功'), block('内层失败'))
  const middle = node('学识', 10, 'b', block('中层成功', [inner]), block('中层失败'))
  const outer = node('感知', 9, 'a', block('外层成功', [middle]), block('外层失败'))
  assert.equal(generateCheck(outer), [
    '<<check "感知" 9 "a">>',
    '  外层成功',
    '  <<check "学识" 10 "b">>',
    '    中层成功',
    '    <<check "力量" 11 "c">>',
    '      内层成功',
    '    <<failure>>',
    '      内层失败',
    '    <</check>>',
    '  <<failure>>',
    '    中层失败',
    '  <</check>>',
    '<<failure>>',
    '  外层失败',
    '<</check>>'
  ].join('\n'))
})

test('四层嵌套仍保持结构', () => {
  let tree = node('感知', 1, 'n4', block('4'), block('4f'))
  for (let level = 3; level >= 1; level--) tree = node('感知', level, 'n' + level, block('成功', [tree]), block('失败'))
  const code = generateCheck(tree)
  assert.equal((code.match(/<<check /g) || []).length, 4)
  assert.equal((code.match(/<<\/check>>/g) || []).length, 4)
  assert.ok(code.includes('        4\n'))
})

test('没有任何分支内容时生成单行空检定', () => {
  assert.equal(generateCheck(node('感知', 11, 'symbol', null, null)), '<<check "感知" 11 "symbol">><</check>>')
})

test('多行剧情逐行缩进，空行保持为空', () => {
  const code = generateCheck(node('感知', 9, 'x', block('第一行\n\n第三行'), block('失败第一行\n\n失败第三行')))
  assert.ok(code.includes('  第一行\n\n  第三行\n'))
  assert.ok(code.includes('<<failure>>\n  失败第一行\n\n  失败第三行\n<</check>>'))
  // 空的失败分支不产生标签
  assert.ok(!generateCheck(node('感知', 9, 'x', block('成功'), block(''))).includes('failure'))
})

test('自定义宏名、参数格式与分支标签', () => {
  const config = {
    macro: 'skillCheck',
    open: '<<{macro} {id} {attr} {difficulty}>>',
    close: '<</{macro}>>',
    branchTags: { failure: '<<else>>' },
    indent: '    '
  }
  const code = generateCheck(node('口才', 12, 'talk_01', block('成功'), block('失败')), config)
  assert.equal(code, [
    '<<skillCheck talk_01 口才 12>>',
    '    成功',
    '<<else>>',
    '    失败',
    '<</skillCheck>>'
  ].join('\n'))
})

test('复合检定 OR：与文档示例一致', () => {
  const code = generateCompound({
    checks: [{ attr: '感知', difficulty: 11, id: 'symbol_perception' }, { attr: '学识', difficulty: 9, id: 'symbol_knowledge' }],
    logic: 'or',
    success: block('你辨认出了科研舰的名称。'),
    failure: block('你无法辨认这个标志。')
  })
  assert.equal(code, [
    '<<check "感知" 11 "symbol_perception">><</check>>',
    '<<check "学识" 9 "symbol_knowledge">><</check>>',
    '<<if $checks.symbol_perception.success or $checks.symbol_knowledge.success>>',
    '  你辨认出了科研舰的名称。',
    '<<else>>',
    '  你无法辨认这个标志。',
    '<</if>>'
  ].join('\n'))
})

test('复合检定 AND、三个检定与自定义表达式', () => {
  const checks = [{ attr: 'a', difficulty: 1, id: 'x' }, { attr: 'b', difficulty: 2, id: 'y' }, { attr: 'c', difficulty: 3, id: 'z' }]
  assert.equal(buildCondition(checks, 'and'), '$checks.x.success and $checks.y.success and $checks.z.success')
  assert.equal(buildCondition(checks.slice(0, 2), 'or'), '$checks.x.success or $checks.y.success')
  assert.equal(buildCondition(checks.slice(0, 1), 'and'), '$checks.x.success')
  assert.equal(buildCondition(checks, 'custom', null, ' $checks.x.success and not $checks.y.success '), '$checks.x.success and not $checks.y.success')
  const code = generateCompound({ checks, logic: 'custom', customExpr: 'ready', success: block('通过'), failure: block('') })
  assert.ok(code.endsWith('<<if ready>>\n  通过\n<</if>>'))
  assert.ok(!code.includes('<<else>>'))
})

test('复合检定的分支里可以嵌套普通检定', () => {
  const code = generateCompound({
    checks: [{ attr: '感知', difficulty: 9, id: 'p' }],
    logic: 'or',
    success: block('你发现了入口。', [node('力量', 10, 'q', block('推开石门'), block('石门纹丝不动'))]),
    failure: block('什么也没发现。')
  })
  assert.ok(code.includes('  <<check "力量" 10 "q">>\n    推开石门\n  <<failure>>\n    石门纹丝不动\n  <</check>>'))
})

test('复合检定缺少条件时抛出错误', () => {
  assert.throws(() => generateCompound({ checks: [], logic: 'and', success: block('x') }), /compound_condition_empty/)
  assert.throws(() => generateCompound({ checks: [{ attr: 'a', difficulty: 1, id: 'x' }], logic: 'custom', customExpr: '  ', success: block('x') }), /compound_condition_empty/)
})

test('结果表达式与逻辑连接词可自定义', () => {
  const code = generateCompound({
    checks: [{ attr: 'a', difficulty: 1, id: 'x' }, { attr: 'b', difficulty: 2, id: 'y' }],
    logic: 'and',
    success: block('ok')
  }, { resultExpr: 'setup.result["{id}"] === true', and: '{a} && {b}', ifOpen: '<<if {condition}>>' })
  assert.ok(code.includes('<<if setup.result["x"] === true && setup.result["y"] === true>>'))
})

test('收集编号：包含各层嵌套与复合检定', () => {
  const inner = node('力量', 11, 'c', block('x'), block('y'))
  const outer = node('感知', 9, 'a', block('x', [inner]), block('y'))
  assert.deepEqual(collectCheckIds(outer), ['a', 'c'])
  const compound = { checks: [{ id: 'p' }, { id: 'q' }], logic: 'or', success: block('x', [outer]), failure: block('y') }
  assert.deepEqual(collectCheckIds(compound), ['p', 'q', 'a', 'c'])
  assert.deepEqual(collectCheckIds(null), [])
})

test('重复编号检测：自身重复与工程中已有编号', () => {
  assert.deepEqual(findDuplicateIds(['a', 'b', 'a']), ['a'])
  assert.deepEqual(findDuplicateIds(['a', 'b'], ['b', 'c']), ['b'])
  assert.deepEqual(findDuplicateIds(['a'], []), [])
  assert.deepEqual(findDuplicateIds([], []), [])
})

test('从已有文本中提取编号', () => {
  const text = '<<check "感知" 9 "opening_01">>x<<failure>>y<</check>>\n<<check "学识" 9 "opening_01">><</check>>\n<<set $x to 1>>\n<<check "力量" 8 "door">><</check>>'
  assert.deepEqual(extractCheckIds(text), ['opening_01', 'door'])
  assert.deepEqual(extractCheckIds('<<other "a" 1 "b">>'), [])
  assert.deepEqual(extractCheckIds(null), [])
  const custom = { macro: 'skillCheck', open: '<<{macro} {id} {attr} {difficulty}>>' }
  assert.deepEqual(extractCheckIds('<<skillCheck talk_01 口才 12>>', custom), ['talk_01'])
  assert.equal(extractCheckIds('x', { open: '<<{macro}>>' }).length, 0)
})

test('宏定义核对：只做字符串层面的判断', () => {
  assert.deepEqual(inspectMacroDefinition("Macro.add('check', { handler: function () {} })", 'check'), { defined: true, via: 'Macro.add' })
  assert.deepEqual(inspectMacroDefinition('Macro.add("addItem", {})', 'addItem'), { defined: true, via: 'Macro.add' })
  assert.deepEqual(inspectMacroDefinition('<<widget "addItem">>', 'addItem'), { defined: true, via: 'widget' })
  assert.deepEqual(inspectMacroDefinition('Macro.add("checkbox", {})', 'check'), { defined: false, via: null })
  assert.deepEqual(inspectMacroDefinition('', 'check'), { defined: false, via: null })
  assert.deepEqual(inspectMacroDefinition(null, ''), { defined: false, via: null })
})

test('校验：返回缺失项', () => {
  assert.deepEqual(validateTarget(node('', 9, 'x', block('a'), block('b'))), ['attr'])
  assert.deepEqual(validateTarget(node('感知', '', '', block('a'), block('b'))), ['id', 'difficulty'])
  assert.deepEqual(validateTarget(node('感知', 9, 'x', block('a'), block('b'))), [])
  assert.deepEqual(validateTarget({ checks: [{ attr: 'a', difficulty: 1 }], logic: 'custom', customExpr: '' }), ['id:0', 'customExpr'])
  assert.deepEqual(validateTarget({ checks: [], logic: 'and' }), ['checks'])
  assert.deepEqual(validateTarget(null), ['target'])
})

test('默认配置与文档示例的宏写法一致', () => {
  assert.equal(DEFAULT_CHECK_CONFIG.open, '<<{macro} "{attr}" {difficulty} "{id}">>')
  assert.equal(DEFAULT_CHECK_CONFIG.close, '<</{macro}>>')
  assert.equal(DEFAULT_CHECK_CONFIG.branchTags.failure, '<<failure>>')
})