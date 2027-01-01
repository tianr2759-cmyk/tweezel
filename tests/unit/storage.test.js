// 运行：npm run test:unit
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createProjectStorage, LEGACY_KEY, PROJECT_RECORD_KEY, SNAPSHOT_LIMITS } from '../../src/services/storage/index.js'

function fakeIdb({ failOpen = false, corruptOnRead = null, breakVerify = false } = {}) {
  const kv = new Map()
  const snaps = new Map()
  let clock = 1000
  return {
    kv,
    snaps,
    async open() {
      if (failOpen) throw new Error('indexeddb_unavailable')
    },
    async kvGet(key) {
      const v = kv.get(key)
      return v ? { ...v, data: corruptOnRead !== null ? corruptOnRead : v.data } : undefined
    },
    async kvPut(record) {
      kv.set(record.key, { ...record })
      if (breakVerify) kv.set(record.key, { ...record, data: record.data + ' ' })
    },
    async snapshotPut(s) {
      snaps.set(s.id, { ...s, createdAt: clock++ })
    },
    async snapshotList(ifid) {
      return [...snaps.values()].filter((s) => s.ifid === ifid)
    },
    async snapshotGet(id) {
      return snaps.get(id)
    },
    async snapshotDelete(ids) {
      for (const id of ids) snaps.delete(id)
    }
  }
}

function fakeLs(initial = {}) {
  const data = new Map(Object.entries(initial))
  return {
    data,
    getItem(k) {
      return data.has(k) ? data.get(k) : null
    },
    setItem(k, v) {
      data.set(k, String(v))
    },
    removeItem(k) {
      data.delete(k)
    }
  }
}

const legacyState = (story) => JSON.stringify({
  counter: 0,
  storyId: 0,
  story,
  theme: 'garden',
  codeDarkTheme: false,
  detectErrPassage: false,
  askInstall: false,
  storyFormatList: [{ val: 'sugarcube-2', finishGet: true, data: { source: 'x'.repeat(1000) } }]
})

const oldStory = () => ({
  title: '旧工程',
  ifid: 'OLD-IFID',
  startNode: '1',
  passage: [
    { name: 'start', pid: '1', data: '你好' },
    { name: 'about', pid: '2' }
  ]
})

test('空环境：使用 IndexedDB，来源为 empty', async () => {
  const idb = fakeIdb()
  const s = createProjectStorage({ idb, ls: fakeLs() })
  const r = await s.init()
  assert.equal(s.info.backend, 'idb')
  assert.equal(r.source, 'empty')
  assert.deepEqual(r.story, [])
  assert.equal(s.info.legacyPresent, false)
})

test('首次运行：迁移旧数据，修复缺失字段，旧键原样保留', async () => {
  const raw = legacyState([oldStory()])
  const idb = fakeIdb()
  const ls = fakeLs({ [LEGACY_KEY]: raw })
  const s = createProjectStorage({ idb, ls })
  const r = await s.init()
  assert.equal(r.source, 'legacy')
  assert.equal(s.info.migrated, true)
  assert.equal(s.info.backend, 'idb')
  assert.equal(r.story.length, 1)
  assert.equal(r.story[0].passage[1].data, '')
  assert.equal(r.story[0].passage[1].tags, '')
  assert.deepEqual(r.story[0].imageList, [])
  assert.deepEqual(r.legacySettings, { theme: 'garden', codeDarkTheme: false, detectErrPassage: false, askInstall: false })
  // 旧数据一字未改
  assert.equal(ls.getItem(LEGACY_KEY), raw)
  // IndexedDB 中已写入迁移结果
  const saved = JSON.parse(idb.kv.get(PROJECT_RECORD_KEY).data)
  assert.deepEqual(saved.story, r.story)
  // 迁移结果里不含故事格式源码
  assert.equal(idb.kv.get(PROJECT_RECORD_KEY).data.includes('xxxx'), false)
})

test('迁移后再次启动：使用 IndexedDB 数据，忽略旧键', async () => {
  const idb = fakeIdb()
  const ls = fakeLs({ [LEGACY_KEY]: legacyState([oldStory()]) })
  const first = createProjectStorage({ idb, ls })
  await first.init()
  await first.saveJson(JSON.stringify({ story: [{ title: '新', ifid: 'NEW', startNode: '1', passage: [] }] }))
  const r = await createProjectStorage({ idb, ls }).init()
  assert.equal(r.source, 'idb')
  assert.equal(r.story[0].title, '新')
})

test('迁移写回校验失败时抛出错误，不标记为已迁移', async () => {
  const s = createProjectStorage({ idb: fakeIdb({ breakVerify: true }), ls: fakeLs({ [LEGACY_KEY]: legacyState([oldStory()]) }) })
  await assert.rejects(() => s.init(), /migration_verification_failed/)
  assert.equal(s.info.migrated, false)
})

test('旧数据无法解析：保留原样，报告错误，不写入 IndexedDB', async () => {
  const idb = fakeIdb()
  const ls = fakeLs({ [LEGACY_KEY]: '{不是 JSON' })
  const s = createProjectStorage({ idb, ls })
  const r = await s.init()
  assert.equal(r.source, 'empty')
  assert.equal(s.info.legacyError, 'parse')
  assert.equal(s.info.legacyPresent, true)
  assert.equal(ls.getItem(LEGACY_KEY), '{不是 JSON')
  assert.equal(idb.kv.size, 0)
})

test('旧数据缺少 story 数组：报告形状错误', async () => {
  const s = createProjectStorage({ idb: fakeIdb(), ls: fakeLs({ [LEGACY_KEY]: '{"a":1}' }) })
  await s.init()
  assert.equal(s.info.legacyError, 'shape')
})

test('旧数据中无法修复的工程被跳过并计数', async () => {
  const raw = legacyState([oldStory(), { title: '坏', ifid: 'X' }, null])
  const s = createProjectStorage({ idb: fakeIdb(), ls: fakeLs({ [LEGACY_KEY]: raw }) })
  const r = await s.init()
  assert.equal(r.story.length, 1)
  assert.equal(s.info.skippedStories, 2)
})

test('IndexedDB 不可用：回退到 localStorage，保存的形状与原版兼容', async () => {
  const ls = fakeLs({ [LEGACY_KEY]: legacyState([oldStory()]) })
  const s = createProjectStorage({ idb: fakeIdb({ failOpen: true }), ls })
  const r = await s.init()
  assert.equal(s.info.backend, 'localstorage')
  assert.equal(r.source, 'legacy')
  await s.saveJson(JSON.stringify({ story: r.story }))
  const stored = JSON.parse(ls.getItem(LEGACY_KEY))
  assert.deepEqual(stored, { story: r.story })
  assert.equal(s.snapshotsAvailable(), false)
  await assert.rejects(() => s.createSnapshot(r.story[0]), /snapshots_unavailable/)
  assert.deepEqual(await s.listSnapshots('OLD-IFID'), [])
})

test('IndexedDB 读取失败：回退到 localStorage', async () => {
  const idb = fakeIdb()
  idb.kvGet = async () => { throw new Error('read_failed') }
  const ls = fakeLs()
  const s = createProjectStorage({ idb, ls })
  const r = await s.init()
  assert.equal(s.info.backend, 'localstorage')
  assert.equal(r.source, 'empty')
})

test('localStorage 配额不足：错误向上抛出', async () => {
  const ls = fakeLs()
  ls.setItem = () => {
    const e = new Error('quota')
    e.name = 'QuotaExceededError'
    throw e
  }
  const s = createProjectStorage({ idb: null, ls })
  await s.init()
  await assert.rejects(() => s.saveJson('{"story":[]}'), /quota/)
})

test('未初始化就保存会被拒绝，不会误写旧键', async () => {
  const ls = fakeLs()
  const s = createProjectStorage({ idb: fakeIdb(), ls })
  await assert.rejects(() => s.saveJson('{"story":[]}'), /storage_not_initialised/)
  assert.equal(ls.getItem(LEGACY_KEY), null)
})

test('没有任何后端：保存时报告不可用', async () => {
  const s = createProjectStorage({ idb: null, ls: null })
  await s.init()
  assert.equal(s.info.backend, 'localstorage')
  await assert.rejects(() => s.saveJson('{"story":[]}'), /storage_unavailable/)
})

test('IndexedDB 内容损坏：拒绝继续写入', async () => {
  const idb = fakeIdb({ corruptOnRead: '{不是 JSON' })
  idb.kv.set(PROJECT_RECORD_KEY, { key: PROJECT_RECORD_KEY, data: '{"story":[]}' })
  const s = createProjectStorage({ idb, ls: fakeLs() })
  const r = await s.init()
  assert.equal(r.source, 'corrupt')
  assert.equal(r.raw, '{不是 JSON')
  await assert.rejects(() => s.saveJson('{"story":[]}'), /storage_corrupt/)
  assert.equal(s.snapshotsAvailable(), false)
})

test('历史版本：创建、列出、读取、删除', async () => {
  const idb = fakeIdb()
  const s = createProjectStorage({ idb, ls: fakeLs() })
  await s.init()
  const story = { title: 'A', ifid: 'IF-A', startNode: '1', passage: [{ name: 'start', pid: '1', data: 'v1' }] }
  const meta = await s.createSnapshot(story, { type: 'manual', label: '手动' })
  assert.equal(meta.ifid, 'IF-A')
  assert.equal(meta.type, 'manual')
  assert.equal(meta.label, '手动')
  assert.equal(meta.passageCount, 1)
  assert.equal(meta.data, undefined)
  const list = await s.listSnapshots('IF-A')
  assert.equal(list.length, 1)
  const loaded = await s.readSnapshot(meta.id)
  assert.deepEqual(loaded, story)
  await s.deleteSnapshot(meta.id)
  assert.deepEqual(await s.listSnapshots('IF-A'), [])
  assert.equal(await s.readSnapshot(meta.id), null)
})

test('历史版本：按类型保留数量上限，其他工程互不影响', async () => {
  const idb = fakeIdb()
  const s = createProjectStorage({ idb, ls: fakeLs() })
  await s.init()
  const story = { title: 'A', ifid: 'IF-A', startNode: '1', passage: [] }
  const other = { title: 'B', ifid: 'IF-B', startNode: '1', passage: [] }
  for (let i = 0; i < SNAPSHOT_LIMITS.auto + 3; i++) await s.createSnapshot(story, { type: 'auto' })
  for (let i = 0; i < 2; i++) await s.createSnapshot(story, { type: 'manual' })
  await s.createSnapshot(other, { type: 'auto' })
  const list = await s.listSnapshots('IF-A')
  assert.equal(list.filter((x) => x.type === 'auto').length, SNAPSHOT_LIMITS.auto)
  assert.equal(list.filter((x) => x.type === 'manual').length, 2)
  assert.equal((await s.listSnapshots('IF-B')).length, 1)
})
