// 运行：node --test tests/unit/sugarCube.test.js
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { StringStream } from '@codemirror/language'
import { tokenize, findMacroBlocks, scanVariables, scanMacroNames, macroTagAt } from '../../src/services/sugarCube.js'
import { sugarCubeLanguage } from '../../src/services/sugarCubeLanguage.js'

// 把 token 转成 [类型, 原文, (宏名)]，便于可读地断言
const slices = (text, tokens = tokenize(text)) => tokens.map((t) => {
  const item = [t.type, text.slice(t.from, t.to)]
  if (t.name !== undefined) item.push(t.name)
  return item
})

// 用真实的 StringStream 逐行驱动流式解析器，收集 [token 名, 原文]
const runStream = (lines) => {
  const state = sugarCubeLanguage.streamParser.startState()
  const out = []
  for (const line of lines) {
    const stream = new StringStream(line, 2, 2)
    while (!stream.eol()) {
      stream.start = stream.pos
      const name = sugarCubeLanguage.streamParser.token(stream, state)
      assert.ok(stream.pos > stream.start, 'token 未推进: ' + JSON.stringify(line))
      out.push([name, line.slice(stream.start, stream.pos)])
    }
  }
  return out
}

test('tokenize 识别所有 token 类型', () => {
  // 宏、文本、临时变量、闭合宏
  assert.deepEqual(slices('<<if $gold is 3>>Hello _tmp<</if>>'), [
    ['macro', '<<if $gold is 3>>', 'if'],
    ['text', 'Hello'],
    ['temp', '_tmp'],
    ['macroClose', '<</if>>', 'if']
  ])
  // 文本、变量、操作符、数字、字符串
  assert.deepEqual(slices('You have $gold and 3 "apples" or is it?'), [
    ['text', 'You'],
    ['text', 'have'],
    ['variable', '$gold'],
    ['operator', 'and'],
    ['number', '3'],
    ['string', '"apples"'],
    ['operator', 'or'],
    ['operator', 'is'],
    ['text', 'it?']
  ])
  // 单引号字符串、HTML 标签、链接
  assert.deepEqual(slices("'single' <b>bold</b> <br/> [[Go|target]]"), [
    ['string', "'single'"],
    ['html', '<b>'],
    ['text', 'bold'],
    ['html', '</b>'],
    ['html', '<br/>'],
    ['link', '[[Go|target]]']
  ])
})

test('tokenize 偏移量精确且按顺序排列', () => {
  const text = 'hi $x <<if $x>>[[a]]'
  assert.deepEqual(tokenize(text), [
    { type: 'text', from: 0, to: 2 },
    { type: 'variable', from: 3, to: 5 },
    { type: 'macro', from: 6, to: 15, name: 'if' },
    { type: 'link', from: 15, to: 20 }
  ])
})

test('注释：块注释、行注释与 HTML 注释（可跨行）', () => {
  const text = 'a /* block\nstill $x <<if>> */ b // line $y\nc <!-- html\ncomment --> d'
  assert.deepEqual(slices(text), [
    ['text', 'a'],
    ['comment', '/* block\nstill $x <<if>> */'],
    ['text', 'b'],
    ['comment', '// line $y'],
    ['text', 'c'],
    ['comment', '<!-- html\ncomment -->'],
    ['text', 'd']
  ])
  // 注释内部不产生宏、链接、字符串等 token
  assert.deepEqual(slices('/* <<if $x>> [[link]] "s" */'), [['comment', '/* <<if $x>> [[link]] "s" */']])
  assert.deepEqual(slices('<!-- <<if $x>> <</if>> -->'), [['comment', '<!-- <<if $x>> <</if>> -->']])
})

test('字符串与链接优先级高于宏和注释', () => {
  // 字符串里的 << 与 // 不生效
  assert.deepEqual(slices('"<<if $x>>" \'// not comment\''), [
    ['string', '"<<if $x>>"'],
    ['string', "'// not comment'"]
  ])
  // 链接里的 << 不生效
  assert.deepEqual(slices('[[<<if $x>>]]'), [['link', '[[<<if $x>>]]']])
  assert.deepEqual(slices('[[a]] <<if $x>> ok'), [
    ['link', '[[a]]'],
    ['macro', '<<if $x>>', 'if'],
    ['text', 'ok']
  ])
})

test('未闭合的 <<、[[、字符串与块注释退化为普通文本', () => {
  // 同一行没有 >> 的宏不是宏（即使下一行有 >>）
  assert.deepEqual(slices('<<if $x\n>>'), [
    ['text', '<<if'],
    ['variable', '$x'],
    ['text', '>>']
  ])
  // 链接内嵌套 [[ 时前一个视为未闭合；完全未闭合的 [[ 是普通文本
  assert.deepEqual(slices('[[a [[b]]'), [
    ['text', '[[a'],
    ['link', '[[b]]']
  ])
  assert.deepEqual(slices('x [[unclosed $v'), [
    ['text', 'x'],
    ['text', '[[unclosed'],
    ['variable', '$v']
  ])
  // 未闭合引号只把引号本身当普通文本，后续内容仍正常切分
  assert.deepEqual(slices('"unterminated <<if $x>>'), [
    ['text', '"unterminated'],
    ['macro', '<<if $x>>', 'if']
  ])
  // 找不到闭合的块注释同样退化为普通文本
  assert.deepEqual(slices('a /* $x'), [
    ['text', 'a'],
    ['text', '/*'],
    ['variable', '$x']
  ])
  // 相邻的普通字符合并为一个 text token
  assert.deepEqual(slices('a<<b'), [['text', 'a<<b']])
})

test('单独的 $、_ 与单词内的下划线不算变量', () => {
  assert.deepEqual(slices('a $ b _ c _9'), [
    ['text', 'a'],
    ['text', '$'],
    ['text', 'b'],
    ['text', '_'],
    ['text', 'c'],
    ['text', '_9']
  ])
  assert.deepEqual(slices('snake_case foo_bar $snake_case _tmp'), [
    ['text', 'snake_case'],
    ['text', 'foo_bar'],
    ['variable', '$snake_case'],
    ['temp', '_tmp']
  ])
})

test('数字与操作符必须独立成词', () => {
  assert.deepEqual(slices('3 3.5 12.75 3. x3 3x v1.5 1.5.2'), [
    ['number', '3'],
    ['number', '3.5'],
    ['number', '12.75'],
    ['number', '3'],
    ['text', '.'],
    ['text', 'x3'],
    ['text', '3x'],
    ['text', 'v1.5'],
    ['text', '1.5.2']
  ])
  assert.deepEqual(slices('is isnot island to token and or not gte lte gt lt eq neq is2'), [
    ['operator', 'is'],
    ['operator', 'isnot'],
    ['text', 'island'],
    ['operator', 'to'],
    ['text', 'token'],
    ['operator', 'and'],
    ['operator', 'or'],
    ['operator', 'not'],
    ['operator', 'gte'],
    ['operator', 'lte'],
    ['operator', 'gt'],
    ['operator', 'lt'],
    ['operator', 'eq'],
    ['operator', 'neq'],
    ['text', 'is2']
  ])
})

test('HTML 标签与普通尖括号', () => {
  assert.deepEqual(slices('a < b > c'), [
    ['text', 'a'],
    ['text', '<'],
    ['text', 'b'],
    ['text', '>'],
    ['text', 'c']
  ])
  assert.deepEqual(slices('<div class="x">text</div>'), [
    ['html', '<div class="x">'],
    ['text', 'text'],
    ['html', '</div>']
  ])
})

test('findMacroBlocks 支持三层嵌套并计算深度', () => {
  const text = [
    '<<if $a>>',
    '  <<if $b>>',
    '    <<if $c>>',
    '    <</if>>',
    '  <</if>>',
    '<</if>>'
  ].join('\n')
  const openA = text.indexOf('<<if $a>>')
  const openB = text.indexOf('<<if $b>>')
  const openC = text.indexOf('<<if $c>>')
  const closeC = text.indexOf('<</if>>')
  const closeB = text.indexOf('<</if>>', closeC + 1)
  const closeA = text.indexOf('<</if>>', closeB + 1)
  assert.deepEqual(findMacroBlocks(text), [
    { name: 'if', openFrom: openA, openTo: openA + 9, closeFrom: closeA, closeTo: closeA + 7, bodyFrom: openA + 9, bodyTo: closeA, depth: 0 },
    { name: 'if', openFrom: openB, openTo: openB + 9, closeFrom: closeB, closeTo: closeB + 7, bodyFrom: openB + 9, bodyTo: closeB, depth: 1 },
    { name: 'if', openFrom: openC, openTo: openC + 9, closeFrom: closeC, closeTo: closeC + 7, bodyFrom: openC + 9, bodyTo: closeC, depth: 2 }
  ])
})

test('findMacroBlocks 忽略未配对标签与字符串/注释/链接里的伪标签', () => {
  // 没有闭合的开始标签（set/else）不构成块
  assert.deepEqual(findMacroBlocks('<<set $x to 1>> <<else>> <<if $a>>'), [])
  // 无开始标签的闭合标签被忽略
  const stray = '<</if>> <<if $a>><</if>>'
  const strayBlocks = findMacroBlocks(stray)
  assert.equal(strayBlocks.length, 1)
  assert.equal(strayBlocks[0].openFrom, stray.indexOf('<<if $a>>'))
  assert.equal(strayBlocks[0].closeFrom, stray.indexOf('<</if>>', stray.indexOf('<<if $a>>')))
  // 字符串、注释与链接里的标签不参与配对
  const mixed = '<<if $a>> "<<if>>" /* <</if>> */ [[<</if>>]] <</if>>'
  const blocks = findMacroBlocks(mixed)
  assert.equal(blocks.length, 1)
  assert.equal(blocks[0].openFrom, 0)
  assert.equal(blocks[0].closeFrom, mixed.lastIndexOf('<</if>>'))
  assert.equal(blocks[0].depth, 0)
})

test('findMacroBlocks 按名称匹配并可嵌套不同宏', () => {
  const text = '<<if $a>><<else>><<for _i to 0>><<set $x to 1>><</for>><</if>>'
  const blocks = findMacroBlocks(text)
  assert.deepEqual(blocks.map((b) => [b.name, b.depth]), [['if', 0], ['for', 1]])
  assert.equal(blocks[0].openFrom, 0)
  assert.equal(blocks[0].bodyFrom, 9)
  assert.equal(blocks[0].bodyTo, text.indexOf('<</if>>'))
  assert.equal(blocks[1].openFrom, text.indexOf('<<for _i to 0>>'))
  assert.equal(blocks[1].closeFrom, text.indexOf('<</for>>'))
})

test('scanVariables 汇总故事变量与临时变量（去重排序，跳过注释/字符串/链接/HTML）', () => {
  const text = [
    '<<set $gold to $gold - 1>>',
    'You have $gold and _temp plus $silver, _temp again, $_weird and $snake_case.',
    '<<if _temp is "text $notvar">><<set $z to _other>><</if>>',
    '/* $comment */ "string $str" [[$link]] <span data="$html"> snake_case foo_bar'
  ].join('\n')
  const result = scanVariables(text)
  assert.deepEqual(result.story, ['$gold', '$_weird', '$silver', '$snake_case', '$z'].sort())
  assert.deepEqual(result.temp, ['_temp', '_other'].sort())
  assert.deepEqual(scanVariables('no vars here'), { story: [], temp: [] })
})

test('scanMacroNames 只返回开始标签的宏名（去重排序）', () => {
  const text = '<<set $a to 1>> <<if $b>><<for _i to 0>><</for>><</if>> " <<instring>> " <<if $b>> <<unclosed'
  assert.deepEqual(scanMacroNames(text), ['for', 'if', 'set'])
  assert.deepEqual(scanMacroNames('no macros'), [])
})

test('macroTagAt 返回覆盖偏移的宏标签', () => {
  const text = 'start <<if $x>> middle <</if>> end'
  const open = text.indexOf('<<if $x>>')
  const close = text.indexOf('<</if>>')
  assert.deepEqual(macroTagAt(text, open), { name: 'if', isClose: false, from: open, to: open + 9 })
  assert.deepEqual(macroTagAt(text, open + 4), { name: 'if', isClose: false, from: open, to: open + 9 })
  assert.deepEqual(macroTagAt(text, open + 8), { name: 'if', isClose: false, from: open, to: open + 9 })
  assert.equal(macroTagAt(text, open + 9), null)
  assert.deepEqual(macroTagAt(text, close), { name: 'if', isClose: true, from: close, to: close + 7 })
  assert.deepEqual(macroTagAt(text, close + 6), { name: 'if', isClose: true, from: close, to: close + 7 })
  assert.equal(macroTagAt(text, close + 7), null)
  assert.equal(macroTagAt(text, 0), null)
  assert.equal(macroTagAt(text, -1), null)
  assert.equal(macroTagAt(text, text.length + 10), null)
  assert.equal(macroTagAt('<</if>>', 0).name, 'if')
  assert.equal(macroTagAt('<<unclosed', 3), null)
})

test('token 完整覆盖非空白字符且互不重叠', () => {
  const samples = [
    'Hello <<if $x is 3>><b>world</b> [[Link|Target]] "str" /* c */ // l\n<<set _t to 1.5>><</if>>',
    'unclosed <<if $x "quote [[link\nnext line <!-- c --> ok',
    '你有 $gold 和 _tmp，共 3 个苹果。[[去酒馆->tavern]]'
  ]
  for (const text of samples) {
    const tokens = tokenize(text)
    let cursor = 0
    for (const tok of tokens) {
      assert.ok(tok.from >= cursor, 'token 重叠: ' + JSON.stringify(tok))
      assert.ok(tok.to > tok.from, '空 token: ' + JSON.stringify(tok))
      for (let k = cursor; k < tok.from; k++) assert.ok(/\s/.test(text[k]), '字符未覆盖: ' + k)
      if (tok.type === 'text') assert.ok(!/\s/.test(text.slice(tok.from, tok.to)), 'text token 不应包含空白')
      cursor = tok.to
    }
    for (let k = cursor; k < text.length; k++) assert.ok(/\s/.test(text[k]), '尾部字符未覆盖: ' + k)
  }
})

test('性能：100 万字符的词法与宏块扫描远低于 1 秒', () => {
  const unit = '<<if $gold is 3>>Hello [[Go->tavern]] "str" /* c */ <b>bold</b> _tmp 12.5 or not <<set $x to 1>><</if>>\n'
  const text = unit.repeat(Math.ceil(1000000 / unit.length)).slice(0, 1000000)
  const start = performance.now()
  const tokens = tokenize(text)
  const blocks = findMacroBlocks(text)
  const elapsed = performance.now() - start
  assert.ok(tokens.length > 0)
  assert.ok(blocks.length > 0)
  assert.ok(elapsed < 1000, '耗时 ' + elapsed.toFixed(1) + ' ms，超过 1000 ms')
})

test('性能：大量未闭合的 << 不产生二次扫描', () => {
  const text = '<<if $x\n'.repeat(140000) + '>>'
  const start = performance.now()
  const tokens = tokenize(text)
  const elapsed = performance.now() - start
  assert.equal(tokens.filter((t) => t.type === 'macro').length, 0)
  assert.ok(elapsed < 1000, '耗时 ' + elapsed.toFixed(1) + ' ms，超过 1000 ms')
})

test('流式解析器：标准 token 名与跨行注释', () => {
  const lines = [
    '<<if $gold is 3>>You have "3" [[Go->tavern]] 42 _tmp<</if>>',
    '/* block',
    'still $incomment <<if>> */ after',
    '<!-- html',
    'comment --> text',
    'a <b>bold</b> // line $nope',
    '<<unclosed $ok "unterminated',
    '[[unclosed [[ok]] << // bang',
    '/* never closed',
    'still inside'
  ]
  const out = runStream(lines)
  const names = new Set(out.map(([name]) => name))
  const expected = ['tagName', 'variableName.special', 'variableName', 'operator', 'number', 'string', 'labelName', 'comment', null]
  for (const name of expected) assert.ok(names.has(name), '缺少 token 名 ' + name)
  const picked = (name) => out.filter(([n]) => n === name).map(([, text]) => text)
  assert.deepEqual(picked('comment'), [
    '/* block',
    'still $incomment <<if>> */',
    '<!-- html',
    'comment -->',
    '// line $nope',
    '// bang',
    '/* never closed',
    'still inside'
  ])
  assert.deepEqual(picked('labelName'), ['[[Go->tavern]]', '[[ok]]'])
  const tags = picked('tagName')
  for (const tag of ['<<if', '>>', '<</if>>', '<b>', '</b>']) assert.ok(tags.includes(tag), '缺少 tagName ' + tag)
  assert.ok(picked('variableName.special').includes('$gold'))
  assert.ok(picked('variableName.special').includes('$ok'))
  assert.ok(picked('variableName').includes('_tmp'))
  assert.ok(picked('operator').includes('is'))
  assert.ok(picked('number').includes('42'))
  assert.ok(picked('number').includes('3'))
  assert.ok(picked('string').includes('"3"'))
})

test('流式解析器：畸形输入不抛错且每个 token 都推进', () => {
  const weird = [
    '<<', '<', '[[', '"', "'", '/*', '<!--', '<<<>>>', '<</>>', '<< >>', '<<if', '<a',
    '//', '$', '_', '<<_x>>', '<<= $x>>', '/*/', '-->', '*/', '<<a $b to "c>>',
    '[[a [[b]]', '<div', '<<if $x is 5>>', '<<if $x>>"', '<!-- a --> <!-- b'
  ]
  for (const line of weird) {
    const out = runStream([line])
    assert.ok(Array.isArray(out))
  }
})
