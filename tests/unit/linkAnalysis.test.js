// 运行：npm run test:unit
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { extractLinkTargets, analyzePassageLinks } from '../../src/services/linkAnalysis.js'

test('extractLinkTargets 覆盖原版支持的链接写法', () => {
  assert.deepEqual(extractLinkTargets('[[about]]'), ['about'])
  assert.deepEqual(extractLinkTargets('[[这是关于|about]]'), ['about'])
  assert.deepEqual(extractLinkTargets('[[前往酒馆->tavern]]'), ['tavern'])
  assert.deepEqual(extractLinkTargets('[[tavern<-前往酒馆]]'), ['tavern'])
  assert.deepEqual(extractLinkTargets('[[a]] 和 [[b]]'), ['a', 'b'])
  assert.deepEqual(extractLinkTargets('[[x][y]]'), ['x][y'])
  assert.deepEqual(extractLinkTargets('[[a->b->c]]'), ['b'])
  assert.deepEqual(extractLinkTargets('没有链接'), [])
  assert.deepEqual(extractLinkTargets(undefined), [])
  assert.deepEqual(extractLinkTargets('[[带空格 ]]'), ['带空格'])
})

test('analyzePassageLinks 区分有效链接与断链', () => {
  const story = {
    passage: [
      { name: 'start', pid: '1', data: '去 [[酒馆]]，或 [[不存在]]，或 [[酒馆]]，或 [[去集市|集市]]' },
      { name: '酒馆', pid: '2', data: '回到 [[start]]' },
      { name: '集市', pid: '3', data: '空' }
    ]
  }
  const r = analyzePassageLinks(story)
  assert.deepEqual(r.byPid.get('1').outbound, ['酒馆', '集市'])
  assert.deepEqual(r.byPid.get('1').broken, ['不存在'])
  assert.deepEqual(r.byPid.get('2').outbound, ['start'])
  assert.deepEqual(r.byPid.get('2').broken, [])
  assert.equal(r.brokenCount, 1)
  assert.deepEqual(r.brokenPassages, ['start'])
})

test('analyzePassageLinks 处理空工程', () => {
  const r = analyzePassageLinks({ passage: [] })
  assert.equal(r.brokenCount, 0)
  assert.equal(r.byPid.size, 0)
  assert.equal(analyzePassageLinks(null).brokenCount, 0)
})
