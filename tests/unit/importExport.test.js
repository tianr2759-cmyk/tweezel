// 运行：npm run test:unit
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseBackup, parseTweeFile, mergeStories } from '../../src/services/importExport.js'

const story = (ifid, extra = {}) => ({
  title: 'T-' + ifid,
  ifid,
  startNode: '1',
  userStyle: '',
  userScript: '',
  storyformats: 'sugarcube-2',
  imageList: [],
  customFormatUrl: '',
  passage: [{ name: 'start', pid: '1', tags: '', data: 'x' }],
  ...extra
})

test('parseBackup 接受单个工程与工程数组', () => {
  const single = parseBackup(JSON.stringify(story('A')))
  assert.equal(single.ok, true)
  assert.equal(single.stories.length, 1)
  const many = parseBackup(JSON.stringify([story('A'), story('B')]))
  assert.equal(many.ok, true)
  assert.deepEqual(many.stories.map((s) => s.ifid), ['A', 'B'])
})

test('parseBackup 拒绝无效内容且不产生工程', () => {
  assert.deepEqual(parseBackup('nope'), { ok: false, error: { code: 'not_json' } })
  assert.deepEqual(parseBackup('[]'), { ok: false, error: { code: 'empty' } })
  const bad = parseBackup(JSON.stringify([story('A'), { title: 'x' }]))
  assert.equal(bad.ok, false)
  assert.equal(bad.error.code, 'invalid')
  assert.equal(bad.error.index, 1)
  assert.deepEqual(bad.error.errors.map((e) => e.code), ['ifid', 'startNode', 'passage'])
  assert.equal(parseBackup('null').ok, false)
})

test('parseBackup 补齐可选字段并给出警告', () => {
  const minimal = { title: 'T', ifid: 'A', startNode: '9', passage: [{ name: 'a', pid: '1' }] }
  const r = parseBackup(JSON.stringify(minimal))
  assert.equal(r.ok, true)
  assert.equal(r.stories[0].passage[0].data, '')
  assert.equal(r.stories[0].passage[0].tags, '')
  assert.equal(r.stories[0].storyformats, 'sugarcube-2')
  assert.deepEqual(r.warnings, [{ code: 'startNode_missing', index: null }])
})

test('parseTweeFile 解析并校验', () => {
  const ok = parseTweeFile(':: StoryTitle\nT\n\n:: A\nx\n')
  assert.equal(ok.ok, true)
  assert.equal(ok.stories[0].title, 'T')
  assert.equal(parseTweeFile(':: StoryTitle\nT\n').ok, false)
  assert.equal(parseTweeFile(123).ok, false)
})

test('mergeStories 替换同 IFID、追加新工程、不修改原数组', () => {
  const existing = [story('A'), story('B')]
  const incoming = [story('B', { title: 'new B' }), story('C')]
  const { stories, replaced } = mergeStories(existing, incoming)
  assert.deepEqual(stories.map((s) => s.ifid), ['A', 'B', 'C'])
  assert.equal(stories[1].title, 'new B')
  assert.deepEqual(replaced, ['B'])
  assert.equal(existing.length, 2)
  assert.equal(existing[1].title, 'T-B')
})

test('mergeStories 处理导入文件内部的重复 IFID', () => {
  const { stories, replaced } = mergeStories([], [story('A', { title: '1' }), story('A', { title: '2' })])
  assert.equal(stories.length, 1)
  assert.equal(stories[0].title, '2')
  assert.deepEqual(replaced, ['A'])
})
