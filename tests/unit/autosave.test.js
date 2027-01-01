// 运行：npm run test:unit
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createAutosave, describeSaveError } from '../../src/services/autosave.js'

function fakeStore(initial) {
  const state = { story: initial }
  return {
    get story() {
      return state.story
    },
    change(fn) {
      fn(state.story)
    }
  }
}

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

function fakeStorage({ failWith = null, slow = 0 } = {}) {
  const writes = []
  return {
    writes,
    async saveJson(json) {
      if (slow) await wait(slow)
      if (failWith) throw failWith
      writes.push(json)
    }
  }
}

test('标记改动后防抖保存，相同内容不重复写入', async () => {
  const store = fakeStore([{ title: 'A', ifid: '1', passage: [] }])
  const storage = fakeStorage()
  const auto = createAutosave(store, storage, { delay: 20 })
  store.change((s) => s[0].passage.push({ name: 'x', pid: '1', data: '一' }))
  auto.touch()
  assert.equal(auto.status.state, 'pending')
  assert.equal(storage.writes.length, 0)
  await wait(60)
  assert.equal(auto.status.state, 'saved')
  assert.equal(storage.writes.length, 1)
  assert.equal(JSON.parse(storage.writes[0]).story[0].passage[0].data, '一')
  // 没有新变更时再次 flush 不写入，状态不变
  await auto.flush()
  assert.equal(storage.writes.length, 1)
  assert.equal(auto.status.state, 'saved')
  auto.stop()
})

test('带初始内容时，内容未变则不写入', async () => {
  const store = fakeStore([{ title: 'A', ifid: '1', passage: [] }])
  const storage = fakeStorage()
  const initialJson = JSON.stringify({ story: store.story })
  const auto = createAutosave(store, storage, { delay: 20, initialJson })
  await auto.flush()
  assert.equal(storage.writes.length, 0)
  assert.equal(auto.status.state, 'idle')
  store.change((s) => { s[0].title = 'B' })
  auto.touch()
  await wait(60)
  assert.equal(storage.writes.length, 1)
  auto.stop()
})

test('flush 立即落盘；保存进行中又有改动时随后补写', async () => {
  const store = fakeStore([{ title: 'A', ifid: '1', passage: [] }])
  const storage = fakeStorage({ slow: 30 })
  const auto = createAutosave(store, storage, { delay: 1000 })
  store.change((s) => s[0].passage.push({ name: 'a', pid: '1', data: '1' }))
  auto.touch()
  const first = auto.flush()
  store.change((s) => s[0].passage.push({ name: 'b', pid: '2', data: '2' }))
  auto.touch()
  await first
  await wait(1100)
  assert.equal(storage.writes.length, 2)
  assert.equal(JSON.parse(storage.writes[1]).story[0].passage.length, 2)
  auto.stop()
})

test('保存失败时进入 error 状态并保留待保存标记，下一次标记可重试', async () => {
  const store = fakeStore([{ title: 'A', ifid: '1', passage: [] }])
  const quota = new Error('quota')
  quota.name = 'QuotaExceededError'
  const storage = fakeStorage({ failWith: quota })
  const auto = createAutosave(store, storage, { delay: 10 })
  store.change((s) => s[0].passage.push({ name: 'x', pid: '1', data: '一' }))
  auto.touch()
  await wait(50)
  assert.equal(auto.status.state, 'error')
  assert.equal(auto.status.error, 'quota')
  assert.equal(auto.status.pendingChanges, true)
  assert.equal(storage.writes.length, 0)
  storage.saveJson = async (json) => storage.writes.push(json)
  store.change((s) => s[0].passage.push({ name: 'y', pid: '2', data: '二' }))
  auto.touch()
  await wait(50)
  assert.equal(auto.status.state, 'saved')
  assert.equal(auto.status.error, null)
  assert.equal(storage.writes.length, 1)
  auto.stop()
})

test('stop 之后不再保存', async () => {
  const store = fakeStore([{ title: 'A', ifid: '1', passage: [] }])
  const storage = fakeStorage()
  const auto = createAutosave(store, storage, { delay: 10 })
  auto.stop()
  store.change((s) => s[0].passage.push({ name: 'x', pid: '1', data: '一' }))
  auto.touch()
  await wait(40)
  assert.equal(storage.writes.length, 0)
  assert.equal(await auto.flush(), false)
})

test('describeSaveError 识别常见错误', () => {
  const quota = new Error('x')
  quota.name = 'QuotaExceededError'
  assert.equal(describeSaveError(quota), 'quota')
  assert.equal(describeSaveError(new Error('storage_corrupt')), 'corrupt')
  assert.equal(describeSaveError(new Error('storage_unavailable')), 'unavailable')
  assert.equal(describeSaveError(new Error('boom')), 'unknown')
  assert.equal(describeSaveError(null), 'unknown')
})
