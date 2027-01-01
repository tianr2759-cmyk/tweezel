// 运行：npm run test:unit
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHistory } from '../../src/services/history.js'

function fakeStorage({ available = true, now = () => 0 } = {}) {
  const snapshots = []
  return {
    snapshots,
    snapshotsAvailable: () => available,
    async listSnapshots(ifid) {
      return snapshots.filter((s) => s.ifid === ifid).map((s) => ({ ...s })).sort((a, b) => b.createdAt - a.createdAt)
    },
    async readSnapshot(id) {
      const found = snapshots.find((s) => s.id === id)
      return found ? JSON.parse(JSON.stringify(found.data)) : null
    },
    async createSnapshot(story, options = {}) {
      const snapshot = { id: 'snap-' + snapshots.length, ifid: story.ifid, type: options.type, label: options.label || '', createdAt: now(), data: JSON.parse(JSON.stringify(story)) }
      snapshots.push(snapshot)
      return { id: snapshot.id, ifid: snapshot.ifid, type: snapshot.type, createdAt: snapshot.createdAt }
    }
  }
}

const story = (data) => ({ title: 'T', ifid: 'IF', startNode: '1', passage: [{ name: 'start', pid: '1', data }] })

test('没有版本或最新版本还很新时不创建自动版本', async () => {
  let now = 100000
  const clock = () => now
  const storage = fakeStorage({ now: clock })
  const history = createHistory(storage, { interval: 1000, now: clock })
  assert.equal(await history.maybeAutoSnapshot(story('a')), null)
  now += 5000
  await history.snapshot(story('a'), { type: 'manual' })
  assert.equal(await history.maybeAutoSnapshot(story('b')), null)
  assert.equal(storage.snapshots.length, 1)
})

test('最新版本已过间隔且内容变化时创建自动版本；内容未变则不创建', async () => {
  let now = 100000
  const clock = () => now
  const storage = fakeStorage({ now: clock })
  const history = createHistory(storage, { interval: 1000, now: clock })
  await history.snapshot(story('a'), { type: 'manual' })
  now += 2000
  const created = await history.maybeAutoSnapshot(story('b'))
  assert.equal(created.type, 'auto')
  assert.equal(storage.snapshots.length, 2)
  now += 2000
  assert.equal(await history.maybeAutoSnapshot(story('b')), null)
  assert.equal(storage.snapshots.length, 2)
})

test('间隔内不重复检查；不支持历史版本时直接返回', async () => {
  let now = 100000
  const clock = () => now
  const storage = fakeStorage({ now: clock })
  const history = createHistory(storage, { interval: 1000, now: clock })
  await history.maybeAutoSnapshot(story('a'))
  await history.snapshot(story('a'), { type: 'manual' })
  now += 500
  assert.equal(await history.maybeAutoSnapshot(story('b')), null)
  assert.equal(storage.snapshots.length, 1)
  const off = createHistory(fakeStorage({ available: false }), { interval: 1, now: clock })
  assert.equal(await off.maybeAutoSnapshot(story('a')), null)
})

test('恢复：先创建保护版本，再替换工程', async () => {
  const storage = fakeStorage()
  const history = createHistory(storage, { interval: 1000 })
  const first = await history.snapshot(story('第一版'), { type: 'manual' })
  const store = { story: [story('第二版')] }
  const restored = await history.restore(store, first.id, { label: '操作前' })
  assert.equal(restored.passage[0].data, '第一版')
  assert.equal(store.story[0].passage[0].data, '第一版')
  assert.equal(storage.snapshots.length, 2)
  const safety = storage.snapshots[1]
  assert.equal(safety.type, 'safety')
  assert.equal(safety.label, '操作前')
  assert.equal(safety.data.passage[0].data, '第二版')
})

test('恢复失败时工程保持不变', async () => {
  const storage = fakeStorage()
  const history = createHistory(storage)
  const store = { story: [story('当前')] }
  await assert.rejects(() => history.restore(store, 'missing'), /snapshot_not_found/)
  const other = await history.snapshot({ title: 'X', ifid: 'OTHER', startNode: '1', passage: [] }, { type: 'manual' })
  await assert.rejects(() => history.restore(store, other.id), /story_not_found/)
  assert.equal(store.story[0].passage[0].data, '当前')
})
