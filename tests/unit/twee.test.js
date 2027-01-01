// 运行：npm run test:unit
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseTwee, serializeTwee, mapTweeFormat } from '../../src/services/twee.js'
import { originalDownloadAsTwee } from './helpers/original.js'

const SAMPLE = `:: StoryTitle
黑鸦领

:: StoryData
{
  "ifid": "D89E7B2A-1111-4222-8333-444444444444",
  "format": "SugarCube",
  "format-version": "2.37.3",
  "start": "集市",
  "zoom": 1
}

:: 集市 [城镇 白天] {"position":"0,0","size":"100,100"}
你来到集市。
时间是 10::30，注意脚下。

<<if $gold > 5>>
  你买了一把剑。
<</if>>

[[酒馆]]

:: 酒馆
酒馆里人声鼎沸。
  缩进的一行

:: StoryScript [script]
window.answer = 42

:: StoryStylesheet [stylesheet]
body { color: red }
`

test('parseTwee 解析标题、元数据、段落、脚本与样式', () => {
  const r = parseTwee(SAMPLE)
  assert.equal(r.ok, true)
  assert.equal(r.story.title, '黑鸦领')
  assert.equal(r.story.ifid, 'D89E7B2A-1111-4222-8333-444444444444')
  assert.equal(r.story.storyformats, 'sugarcube-2')
  assert.deepEqual(r.story.passage.map((p) => [p.name, p.pid, p.tags]), [['集市', '1', '城镇 白天'], ['酒馆', '2', '']])
  assert.equal(r.story.startNode, '1')
  assert.equal(r.story.userScript, 'window.answer = 42')
  assert.equal(r.story.userStyle, 'body { color: red }')
  assert.deepEqual(r.warnings, [])
})

test('parseTwee 保留正文中的 "::" 与缩进', () => {
  const r = parseTwee(SAMPLE)
  const market = r.story.passage[0].data
  assert.ok(market.includes('时间是 10::30，注意脚下。'))
  assert.ok(market.includes('<<if $gold > 5>>\n  你买了一把剑。\n<</if>>'))
  assert.ok(r.story.passage[1].data.includes('  缩进的一行'))
})

test('serializeTwee → parseTwee → serializeTwee 稳定', () => {
  const first = serializeTwee(parseTwee(SAMPLE).story, { name: 'SugarCube', version: '2.37.3' })
  const second = serializeTwee(parseTwee(first).story, { name: 'SugarCube', version: '2.37.3' })
  assert.equal(second, first)
  const again = parseTwee(second)
  assert.deepEqual(again.story.passage, parseTwee(first).story.passage)
})

test('新导出与原版导出解析后内容一致', () => {
  const story = parseTwee(SAMPLE).story
  const format = { name: 'SugarCube', version: '2.37.3' }
  const mine = parseTwee(serializeTwee(story, format)).story
  const original = parseTwee(originalDownloadAsTwee(story, format.name, format.version)).story
  assert.deepEqual(mine, original)
})

test('原版导出经导入后不再累积空行', () => {
  const story = parseTwee(SAMPLE).story
  const once = parseTwee(originalDownloadAsTwee(story, 'SugarCube', '2.37.3')).story
  const twice = parseTwee(originalDownloadAsTwee(once, 'SugarCube', '2.37.3')).story
  assert.deepEqual(twice.passage, once.passage)
  assert.equal(twice.userScript, once.userScript)
})

test('段落正文结尾空行被去掉，内部空行保留', () => {
  const r = parseTwee(':: A\n第一行\n\n第二行\n\n\n\n:: B\n内容\n')
  assert.equal(r.story.passage[0].data, '第一行\n\n第二行')
  assert.equal(r.story.passage[1].data, '内容')
})

test('CRLF 输入被统一为 \\n', () => {
  const r = parseTwee(':: StoryTitle\r\n标题\r\n\r\n:: A\r\n一\r\n二\r\n')
  assert.equal(r.story.title, '标题')
  assert.equal(r.story.passage[0].data, '一\n二')
})

test('多个标签组与特殊段落按标签识别', () => {
  const r = parseTwee(':: A [x][y]\n正文\n\n:: MyScript [script]\nvar a = 1\n\n:: MyStyle [stylesheet]\nb{}\n')
  assert.equal(r.story.passage[0].tags, 'x y')
  assert.equal(r.story.userScript, 'var a = 1')
  assert.equal(r.story.userStyle, 'b{}')
})

test('起始段落缺失时回退到第一个段落并警告', () => {
  const r = parseTwee(':: StoryData\n{"start":"不存在"}\n\n:: A\nx\n\n:: B\ny\n')
  assert.equal(r.ok, true)
  assert.equal(r.story.startNode, '1')
  assert.deepEqual(r.warnings.filter((w) => w.code === 'start_missing'), [{ code: 'start_missing', name: '不存在' }])
})

test('缺少标题、IFID、脚本、样式时补默认值并警告', () => {
  const r = parseTwee(':: A\nx\n')
  assert.equal(r.ok, true)
  assert.equal(r.story.title, 'A')
  assert.match(r.story.ifid, /^[0-9A-F-]{36}$/)
  assert.equal(r.story.userScript, '// Type Your Own Javascript In Here')
  assert.equal(r.story.userStyle, '/* Design Your Styling In Here */')
  assert.deepEqual(r.warnings.map((w) => w.code).sort(), ['ifid_missing', 'title_missing'])
})

test('StoryData 损坏不阻断导入', () => {
  const r = parseTwee(':: StoryData\n{不是 JSON\n\n:: A\nx\n')
  assert.equal(r.ok, true)
  assert.ok(r.warnings.some((w) => w.code === 'story_data_invalid'))
})

test('没有段落时返回错误', () => {
  assert.deepEqual(parseTwee(':: StoryTitle\n只有标题\n'), { ok: false, error: { code: 'no_passages' } })
  assert.deepEqual(parseTwee(''), { ok: false, error: { code: 'no_passages' } })
  assert.deepEqual(parseTwee(null), { ok: false, error: { code: 'not_text' } })
})

test('格式映射：版本完全一致时不警告', () => {
  assert.deepEqual(mapTweeFormat('SugarCube', '2.37.3'), { val: 'sugarcube-2', exact: true })
  assert.deepEqual(mapTweeFormat('Harlowe', '3.3.9'), { val: 'harlowe-3', exact: true })
  assert.deepEqual(mapTweeFormat('Harlowe', '2.1.0'), { val: 'harlowe-2', exact: true })
  assert.deepEqual(mapTweeFormat('Chapbook', '1.2.3'), { val: 'chapbook-1', exact: true })
  assert.deepEqual(mapTweeFormat('Snowman', '2.0.2'), { val: 'snowman-2', exact: true })
  assert.deepEqual(mapTweeFormat('SugarCube', '2.36.1'), { val: 'sugarcube-2', exact: false })
  assert.deepEqual(mapTweeFormat('Harlowe', '1.2.4'), { val: 'harlowe-2', exact: false })
  assert.deepEqual(mapTweeFormat('SomethingElse', '1.0'), { val: 'sugarcube-2', exact: false, unknown: true })
})

test('版本不一致的格式在导入时给出警告', () => {
  const r = parseTwee(':: StoryData\n{"format":"SugarCube","format-version":"2.49.0","ifid":"X","start":"A"}\n\n:: A\nx\n')
  assert.deepEqual(r.warnings.filter((w) => w.code === 'format_changed'), [{ code: 'format_changed', from: 'SugarCube 2.49.0', to: 'sugarcube-2' }])
})

test('serializeTwee 在起始段落无效时回退到第一个段落', () => {
  const story = { title: 'T', ifid: 'I', startNode: '99', userScript: '', userStyle: '', imageList: [], passage: [{ name: 'A', pid: '1', tags: '', data: 'x' }] }
  const text = serializeTwee(story, { name: 'SugarCube', version: '2.37.3' })
  assert.ok(text.includes('"start": "A"'))
  assert.ok(text.includes(':: A{"position":"0,0","size":"100,100"}\nx\n'))
})

test('图片占位符在导出时被替换，未知图片原样保留', () => {
  const story = {
    title: 'T', ifid: 'I', startNode: '1', userScript: '', userStyle: '',
    imageList: [{ id: '1', name: 'sword', src: 'data:image/png;base64,AAA' }],
    passage: [{ name: 'A', pid: '1', tags: '', data: '<img src="%img% sword %" /> <img src="%img% unknown %" />' }]
  }
  const text = serializeTwee(story, { name: 'SugarCube', version: '2.37.3' })
  assert.ok(text.includes('<img src="data:image/png;base64,AAA" />'))
  assert.ok(text.includes('%img% unknown %'))
})
