// 运行：npm run test:unit
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { analyzeVariables, STANDARD_MACROS } from '../../src/services/variableAnalysis.js'

const CHECK_CONFIG = { macro: 'check', open: '<<{macro} "{attr}" {difficulty} "{id}">>', branchTags: { failure: '<<failure>>' } }

const project = () => ({
  title: '测试',
  ifid: 'IFID',
  startNode: '1',
  userScript: 'var helper = 1;\nState.variables.$gold = 10;\nMacro.add("myMacro", function () {});',
  passage: [
    { pid: '1', name: 'StoryInit', tags: '', data: '<<set $strength to 8>>\n<<set $player to { knowledge: 3 }>>' },
    { pid: '2', name: '铁匠铺', tags: '', data: '<<if $strength gte 5>>解锁高级训练。<<else>>普通交谈。<</if>>\n<<set $gold to $gold + 5>>\n<<run $counter++>>\n<<script>>$flag = true;<</script>>\n你有 $gold 枚金币，$unknown 在这里。' },
    { pid: '3', name: '集市', tags: '', data: '<<check "感知" 9 "forge_01">>发现暗门。<</check>>\n<<check "学识" 9 "forge_01">>认出标志。<</check>>\n<<myMacro "x">><<print _hint>>' }
  ]
})

test('读写分类：set / run / script 里的赋值算写入，其余算读取', () => {
  const result = analyzeVariables(project(), { checkConfig: CHECK_CONFIG })
  const byName = new Map(result.variables.map((item) => [item.name, item]))
  // StoryInit 里的写入算初始化
  assert.deepEqual(byName.get('$strength').initialized.map((item) => item.name), ['StoryInit'])
  assert.equal(byName.get('$strength').writes.length, 0)
  assert.deepEqual(byName.get('$strength').reads.map((item) => item.name), ['铁匠铺'])
  // 段落里的写入算修改
  assert.deepEqual(byName.get('$gold').writes.map((item) => item.name), ['铁匠铺'])
  // <<set $gold to $gold + 5>>：左边写入、右边读取；正文里的 $gold 也是读取
  assert.equal(byName.get('$gold').reads.filter((item) => item.name === '铁匠铺').length, 2)
  // <<run $counter++>> 算写入；工程脚本里的写入算初始化
  assert.deepEqual(byName.get('$counter').writes.map((item) => item.name), ['铁匠铺'])
  assert.equal(byName.get('$gold').initialized.length, 1)
  assert.equal(byName.get('$gold').initialized[0].script, true)
  assert.equal(byName.get('$flag').writes.length, 1)
  // 纯文本里的变量只算读取
  assert.equal(byName.get('$unknown').reads.length, 1)
  assert.equal(byName.get('_hint').reads.length, 1)
  assert.equal(byName.get('_hint').kind, 'temp')
})

test('属性与状态对象：记录访问路径', () => {
  const p = project()
  p.passage[1].data += '\n<<if $player.knowledge gte 3>>你知道这件事。<</if>>'
  const result = analyzeVariables(p, { checkConfig: CHECK_CONFIG })
  const player = result.variables.find((item) => item.name === '$player')
  assert.deepEqual(player.properties, ['.knowledge'])
})

test('疑似未初始化：只读取、没有任何写入的变量', () => {
  const result = analyzeVariables(project(), { checkConfig: CHECK_CONFIG })
  assert.deepEqual(result.uninitialized, ['$unknown'])
  assert.equal(result.counts.uninitialized, 1)
})

test('重复检定编号', () => {
  const result = analyzeVariables(project(), { checkConfig: CHECK_CONFIG })
  assert.equal(result.duplicateIds.length, 1)
  assert.equal(result.duplicateIds[0].id, 'forge_01')
  assert.equal(result.duplicateIds[0].locations.length, 2)
  assert.deepEqual(result.duplicateIds[0].locations.map((item) => item.name), ['集市', '集市'])
})

test('自定义宏与无法识别的宏', () => {
  const result = analyzeVariables(project(), { checkConfig: CHECK_CONFIG })
  // 工程脚本里用 Macro.add 定义的宏算自定义宏
  assert.deepEqual(result.customMacros, ['myMacro'])
  assert.deepEqual(result.unknownMacros, [])
  // 没有定义的宏会被标记
  const p = project()
  p.passage[2].data += '\n<<mysteryMacro>>'
  const second = analyzeVariables(p, { checkConfig: CHECK_CONFIG })
  assert.deepEqual(second.unknownMacros.map((item) => item.name), ['mysteryMacro'])
  assert.equal(second.unknownMacros[0].locations.length, 1)
  // 标准宏不算
  assert.ok(STANDARD_MACROS.has('if'))
  assert.ok(STANDARD_MACROS.has('print'))
})

test('工程脚本里可静态识别的声明', () => {
  const result = analyzeVariables(project(), { checkConfig: CHECK_CONFIG })
  assert.deepEqual(result.declarations, [{ name: 'helper', line: 1 }])
})

test('空工程与缺省字段不抛错', () => {
  const empty = analyzeVariables({ passage: [] })
  assert.deepEqual(empty.variables, [])
  assert.deepEqual(empty.uninitialized, [])
  assert.deepEqual(empty.duplicateIds, [])
  assert.deepEqual(empty.unknownMacros, [])
  assert.deepEqual(analyzeVariables(null).variables, [])
})