// 运行：npm run test:unit
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildGameHtml, buildStoryDataHtml, escapeStoryName } from '../../src/services/gameBuilder.js'
import { APP_VERSION } from '../../src/version.js'
import { originalCreateTheStory } from './helpers/original.js'

const format = {
  name: 'SugarCube',
  version: '2.37.3',
  source: '<!DOCTYPE html><html><head><title>{{STORY_NAME}}</title></head><body>{{STORY_DATA}}<script>var n = generateName("{{STORY_NAME}}");</script></body></html>'
}

const story = () => ({
  title: '黑鸦领',
  ifid: 'D89E7B2A-1111-4222-8333-444444444444',
  startNode: '1',
  userStyle: 'body { color: red }',
  userScript: 'window.answer = 42\n// <</script> 不应出现在脚本里',
  storyformats: 'sugarcube-2',
  imageList: [],
  customFormatUrl: '',
  passage: [
    { name: '集市', pid: '1', tags: '城镇', data: '你来到集市。\n<<set $gold to 5>>\n[[酒馆]]' },
    { name: '酒馆', pid: '2', tags: '', data: "It's <b>bold</b> & \"quoted\" <<if $x is true>>ok<</if>>" }
  ]
})

test('单段落工程：输出与原版逐字节一致', () => {
  const s = story()
  s.userScript = 'window.answer = 42'
  s.passage = [s.passage[0]]
  assert.equal(buildGameHtml(s, format), originalCreateTheStory(s, format, APP_VERSION))
})

test('多段落工程：输出标准的单层 tw-storydata 结构', () => {
  const s = story()
  s.userScript = 'window.answer = 42'
  const html = buildGameHtml(s, format)
  const original = originalCreateTheStory(s, format, APP_VERSION)
  assert.equal((html.match(/<tw-storydata /g) || []).length, 1)
  // 原版在循环内反复包裹整段数据：两个段落就会产生两层嵌套，体积随段落数平方增长
  assert.equal((original.match(/<tw-storydata /g) || []).length, 2)
  for (const p of s.passage) {
    const tag = '<tw-passagedata pid="' + p.pid + '"'
    assert.ok(html.includes(tag) && original.includes(tag))
  }
  assert.ok(html.includes('<tw-passagedata pid="2" name="酒馆" tags="" position="100,100" size="100,100">'))
})

test('段落标签缺失时导出空标签而不是 "undefined"', () => {
  const s = story()
  delete s.passage[0].tags
  const html = buildStoryDataHtml(s, format)
  assert.ok(html.includes('<tw-passagedata pid="1" name="集市" tags="" position="100,100" size="100,100">'))
  assert.ok(!html.includes('undefined'))
})

test('正文与脚本中的 $&、$1、$`、$$ 不会被当作替换模式', () => {
  const s = story()
  s.passage[0].data = '价格 $& 100，$1 与 $` 以及 $$'
  s.userScript = 'var re = /a$&b/; var t = "$1 $` $$";'
  const html = buildGameHtml(s, format)
  assert.ok(html.includes('价格 $&amp; 100，$1 与 $` 以及 $$'))
  assert.ok(html.includes('var re = /a$&b/; var t = "$1 $` $$";'))
  // 原版用字符串替换，同一内容会被替换模式破坏
  assert.notEqual(originalCreateTheStory(s, format, APP_VERSION), html)
})

test('属性值被转义，不会破坏 HTML 结构', () => {
  const s = story()
  s.title = 'A & B <c> "d"'
  s.passage[0].name = '铁匠的"秘密" & <矿>'
  s.passage[0].tags = 'a"b'
  const html = buildStoryDataHtml(s, format)
  assert.ok(html.includes('name="A &amp; B &lt;c&gt; &quot;d&quot;"'))
  assert.ok(html.includes('name="铁匠的&quot;秘密&quot; &amp; &lt;矿&gt;"'))
  assert.ok(html.includes('tags="a&quot;b"'))
})

test('脚本与样式中的结束标签被中和', () => {
  const s = story()
  s.userScript = 'var a = "</script>"; var b = \'</SCRIPT>\';'
  s.userStyle = 'body::after { content: "</style>" }'
  const html = buildStoryDataHtml(s, format)
  assert.ok(html.includes('var a = "<\\/script>"; var b = \'<\\/SCRIPT>\';'))
  assert.ok(html.includes('content: "<\\/style>"'))
  assert.equal(html.match(/<\/script>/gi).length, 1)
  assert.equal(html.match(/<\/style>/gi).length, 1)
})

test('工程名按 JS 字符串转义', () => {
  assert.equal(escapeStoryName('普通名称'), '普通名称')
  assert.equal(escapeStoryName('他说"你好" \\ 路径'), '他说\\"你好\\" \\\\ 路径')
  assert.equal(escapeStoryName('第一行\n第二行'), '第一行\\n第二行')
  assert.equal(escapeStoryName('a</script>b'), 'a<\\/script>b')
  const s = story()
  s.title = '他说"你好"'
  const html = buildGameHtml(s, format)
  assert.ok(html.includes('generateName("他说\\"你好\\"")'))
  assert.ok(html.includes('<title>他说\\"你好\\"</title>'))
})

test('图片占位符在编译时被替换', () => {
  const s = story()
  s.imageList = [{ id: '1', name: 'sword', src: 'data:image/png;base64,AAA' }]
  s.passage[0].data = '<img src="%img% sword %" />'
  assert.ok(buildStoryDataHtml(s, format).includes('&lt;img src=&quot;data:image/png;base64,AAA&quot; /&gt;'))
})

test('2000 个段落可以线性时间编译', () => {
  const s = story()
  s.passage = []
  for (let i = 0; i < 2000; i++) {
    s.passage.push({ name: '段落' + i, pid: String(i + 1), tags: '', data: '这是第 ' + i + ' 个段落。'.repeat(40) + '\n[[段落' + ((i + 1) % 2000) + ']]' })
  }
  const t0 = process.hrtime.bigint()
  const html = buildGameHtml(s, format)
  const ms = Number(process.hrtime.bigint() - t0) / 1e6
  assert.equal((html.match(/<tw-passagedata /g) || []).length, 2000)
  assert.ok(ms < 3000, `编译耗时 ${ms.toFixed(0)}ms`)
})
