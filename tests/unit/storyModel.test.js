// 运行：npm run test:unit
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  createStory, generateIfid, nextPid, nextImageId, validateStory, normalizeStory, repairStory,
  DEFAULT_USER_STYLE, DEFAULT_USER_SCRIPT
} from '../../src/services/storyModel.js'

const base = () => ({
  title: '测试工程',
  ifid: 'AAAAAAAA-BBBB-4CCC-8DDD-EEEEEEEEEEEE',
  startNode: '1',
  userStyle: 'body {}',
  userScript: 'window.x = 1',
  storyformats: 'sugarcube-2',
  imageList: [],
  customFormatUrl: '',
  passage: [
    { name: 'start', pid: '1', tags: '', data: '你好 [[about]]' },
    { name: 'about', pid: '2', tags: '设定', data: '关于' }
  ]
})

test('generateIfid 输出大写 UUID v4', () => {
  const id = generateIfid()
  assert.match(id, /^[0-9A-F]{8}-[0-9A-F]{4}-4[0-9A-F]{3}-[89AB][0-9A-F]{3}-[0-9A-F]{12}$/)
  assert.notEqual(generateIfid(), generateIfid())
  // 固定随机字节时结果稳定，便于回归
  assert.equal(generateIfid(() => 0x5a), generateIfid(() => 0x5a))
})

test('createStory 生成与原版同构的工程', () => {
  const s = createStory('新工程')
  assert.equal(s.title, '新工程')
  assert.equal(s.startNode, '1')
  assert.equal(s.storyformats, 'sugarcube-2')
  assert.equal(s.userStyle, DEFAULT_USER_STYLE)
  assert.equal(s.userScript, DEFAULT_USER_SCRIPT)
  assert.deepEqual(s.passage.map((p) => [p.name, p.pid]), [['start', '1'], ['about', '2']])
  assert.ok(s.passage[0].data.includes('[[about]]'))
  assert.deepEqual(s.imageList, [])
})

test('nextPid / nextImageId 取最小空缺', () => {
  assert.equal(nextPid([{ pid: '1' }, { pid: '2' }]), '3')
  assert.equal(nextPid([{ pid: '2' }, { pid: '3' }]), '1')
  assert.equal(nextPid([]), '1')
  assert.equal(nextPid([{ pid: '1' }, { pid: '3' }]), '2')
  assert.equal(nextImageId([{ id: '1' }]), '2')
})

test('validateStory 接受合法工程', () => {
  const r = validateStory(base())
  assert.equal(r.ok, true)
  assert.deepEqual(r.errors, [])
  assert.deepEqual(r.warnings, [])
})

test('validateStory 拒绝缺失字段与重复项', () => {
  const codes = (raw) => validateStory(raw).errors.map((e) => e.code)
  assert.deepEqual(codes(null), ['not_object'])
  assert.deepEqual(codes([]), ['not_object'])
  assert.deepEqual(codes({ ...base(), title: '' }), ['title'])
  assert.deepEqual(codes({ ...base(), ifid: undefined }), ['ifid'])
  assert.deepEqual(codes({ ...base(), startNode: '' }), ['startNode'])
  assert.deepEqual(codes({ ...base(), passage: 'x' }), ['passage'])
  assert.deepEqual(codes({ ...base(), passage: [null] }), ['passage_item'])
  assert.deepEqual(codes({ ...base(), passage: [{ pid: '1', data: '' }] }), ['passage_name'])
  assert.deepEqual(codes({ ...base(), passage: [{ name: 'a', pid: '', data: '' }] }), ['passage_pid'])
  assert.deepEqual(codes({ ...base(), passage: [{ name: 'a', pid: '1', data: 5 }] }), ['passage_data'])
  const dupName = base()
  dupName.passage[1].name = 'start'
  assert.deepEqual(codes(dupName), ['passage_name_duplicate'])
  const dupPid = base()
  dupPid.passage[1].pid = '1'
  assert.deepEqual(codes(dupPid), ['passage_pid_duplicate'])
})

test('validateStory 对无效起始段落只给警告', () => {
  const r = validateStory({ ...base(), startNode: '99' })
  assert.equal(r.ok, true)
  assert.deepEqual(r.warnings, [{ code: 'startNode_missing' }])
})

test('normalizeStory 补齐可选字段并保留未知字段', () => {
  const raw = {
    title: 'T', ifid: 7, startNode: 1,
    passage: [{ name: 'a', pid: 2, data: 'x', custom: 1 }],
    authorField: 'keep-me'
  }
  const s = normalizeStory(raw)
  assert.equal(s.ifid, '7')
  assert.equal(s.startNode, '1')
  assert.equal(s.userStyle, '')
  assert.equal(s.userScript, '')
  assert.equal(s.storyformats, 'sugarcube-2')
  assert.deepEqual(s.imageList, [])
  assert.equal(s.passage[0].pid, '2')
  assert.equal(s.passage[0].tags, '')
  assert.equal(s.passage[0].custom, 1)
  assert.equal(s.authorField, 'keep-me')
  assert.notEqual(s, raw)
})

test('repairStory 尽量保留旧数据', () => {
  const legacy = {
    title: '旧', ifid: 'IFID-1', startNode: '5',
    passage: [
      { name: 'a', pid: '1' },
      { name: 'a', pid: '2', data: 'dup name' },
      { name: 'b', pid: '1', data: 'dup pid' },
      null,
      { name: '', pid: '9', data: 'no name' }
    ]
  }
  const { story, report } = repairStory(legacy)
  assert.equal(story.passage.length, 1)
  assert.equal(story.passage[0].data, '')
  assert.equal(story.passage[0].tags, '')
  assert.equal(story.startNode, '1')
  assert.equal(report.droppedPassages, 4)
  assert.equal(repairStory({ ifid: 'x' }).story, null)
  assert.equal(repairStory(null).story, null)
})
