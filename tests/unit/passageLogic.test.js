// 运行：npm run test:unit
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { analyzePassageLogic, splitCondition, macroNameOfTag } from '../../src/services/passageLogic.js'

const types = (nodes) => nodes.map((node) => node.type)

test('条件拆分：顶层 and / or / && / ||，保留连接词与顺序', () => {
  assert.deepEqual(splitCondition('$a is 1 and $b is 2'), [
    { raw: '$a is 1', connector: 'and' },
    { raw: '$b is 2', connector: null }
  ])
  assert.deepEqual(splitCondition('$a || $b'), [
    { raw: '$a', connector: 'or' },
    { raw: '$b', connector: null }
  ])
  // 括号里的连接词不拆
  assert.deepEqual(splitCondition('($a and $b) or $c'), [
    { raw: '($a and $b)', connector: 'or' },
    { raw: '$c', connector: null }
  ])
  // 字符串里的 and 不算连接词
  assert.deepEqual(splitCondition('$x is "a and b"'), [{ raw: '$x is "a and b"', connector: null }])
  // 标识符的一部分不算连接词
  assert.deepEqual(splitCondition('$android is true'), [{ raw: '$android is true', connector: null }])
  assert.deepEqual(splitCondition(''), [{ raw: '', connector: null }])
})

test('if / elseif / else 与嵌套条件', () => {
  const text = [
    '进入铁匠铺。',
    '<<if $smith is present>>',
    '<<if $sword gte 5>>',
    '解锁高级训练。',
    '<<else>>',
    '普通交谈。',
    '<</if>>',
    '<<elseif $waiting>>',
    '等待。',
    '<<else>>',
    '离开。',
    '<</if>>'
  ].join('\n')
  const { root, limits } = analyzePassageLogic(text)
  assert.deepEqual(limits, [])
  assert.deepEqual(types(root.children), ['text', 'if'])
  const outer = root.children[1]
  assert.equal(outer.condition.parts[0].raw, '$smith is present')
  assert.deepEqual(outer.branches.map((branch) => branch.kind), ['if', 'elseif', 'else'])
  assert.equal(outer.branches[1].condition.raw, '$waiting')
  const inner = outer.branches[0].children.find((node) => node.type === 'if')
  assert.deepEqual(inner.branches.map((branch) => branch.kind), ['if', 'else'])
  assert.equal(inner.branches[0].children[0].text, '解锁高级训练。')
  assert.equal(inner.branches[1].children[0].text, '普通交谈。')
  assert.equal(outer.branches[2].children[0].text, '离开。')
})

test('检定宏与成功失败分支', () => {
  const text = '<<check "感知" 9 "forge_01">>发现暗门。<<failure>>什么也没有。<</check>>'
  const { root, limits } = analyzePassageLogic(text)
  assert.deepEqual(limits, [])
  const check = root.children[0]
  assert.equal(check.type, 'check')
  assert.equal(check.macro, 'check')
  assert.deepEqual(check.branches.map((branch) => branch.kind), ['success', 'failure'])
  assert.equal(check.branches[0].children[0].text, '发现暗门。')
  assert.equal(check.branches[1].children[0].text, '什么也没有。')
  // 自定义检定宏名与分支标签
  const custom = analyzePassageLogic('<<roll "力量" 12>>成功<<miss>>失败<</roll>>', { checkMacro: 'roll', branchTags: ['<<miss>>'] })
  assert.equal(custom.root.children[0].type, 'check')
  assert.deepEqual(custom.root.children[0].branches.map((branch) => branch.kind), ['success', 'miss'])
  assert.equal(macroNameOfTag('<<failure>>'), 'failure')
  assert.equal(macroNameOfTag('不是标签'), null)
})

test('剧情选项：[[...]] 与 <<link>>', () => {
  const { root } = analyzePassageLogic('去 [[集市]]，或者 [[看看|酒馆]]，或者 <<link "去铁匠铺" "smithy">>。')
  const options = root.children.filter((node) => node.type === 'option')
  assert.equal(options.length, 3)
  assert.deepEqual(options.map((node) => node.target), ['集市', '酒馆', 'smithy'])
  // 设值器形式无法确定目标
  const setter = analyzePassageLogic('[[集市][$x = 1]]').root.children[0]
  assert.equal(setter.type, 'option')
  assert.equal(setter.target, null)
})

test('无法识别的宏与 JavaScript 标记分析限制', () => {
  const text = '<<script>>window.x = 1<</script>><<set $x to 1>><<myMacro "a">>正文'
  const { root, limits, counts } = analyzePassageLogic(text)
  assert.deepEqual(types(root.children), ['javascript', 'javascript', 'unknown', 'text'])
  assert.deepEqual(limits.map((item) => item.reason), ['javascript', 'javascript', 'unknown_macro'])
  assert.equal(counts.limits, 3)
  // 标准宏不算限制
  assert.deepEqual(analyzePassageLogic('<<print $x>>').limits, [])
  assert.equal(analyzePassageLogic('<<print $x>>').root.children[0].type, 'macro')
})

test('未闭合或多余的标签只标记限制，不抛错', () => {
  const unclosed = analyzePassageLogic('<<if $a>>正文')
  assert.deepEqual(unclosed.limits.map((item) => item.reason), ['unclosed'])
  const stray = analyzePassageLogic('正文<</if>>')
  assert.deepEqual(stray.limits.map((item) => item.reason), ['unmatched_close'])
  const loose = analyzePassageLogic('<<else>>正文')
  assert.deepEqual(loose.limits.map((item) => item.reason), ['branch_without_open'])
  assert.deepEqual(analyzePassageLogic('').root.children, [])
  assert.deepEqual(analyzePassageLogic(null).root.children, [])
})

test('节点带源码位置与行号', () => {
  const text = '第一行\n<<if $a>>\n第二行\n<</if>>'
  const { root } = analyzePassageLogic(text)
  const [first, condition] = root.children
  assert.equal(first.line, 1)
  assert.equal(text.slice(first.from, first.to), '第一行')
  assert.equal(condition.line, 2)
  assert.equal(text.slice(condition.from, condition.to), '<<if $a>>\n第二行\n<</if>>')
  assert.equal(text.slice(condition.branches[0].from, condition.branches[0].to), '<<if $a>>\n第二行\n')
})