// 工程数据的持久化（纯逻辑，后端可注入，便于单元测试）。
// - 主存储：IndexedDB，单条记录保存全部工程 JSON。
// - 回退：IndexedDB 不可用时读写 localStorage 的旧键 "story"，数据形状与原版兼容。
// - 迁移：首次运行时把旧数据导入 IndexedDB；旧键原样保留，不删除，作为回滚与兜底。
// - 历史版本：仅 IndexedDB 可用时提供。

import { repairStory } from '../storyModel.js'

export const LEGACY_KEY = 'story'
export const PROJECT_RECORD_KEY = 'projects'
export const SNAPSHOT_LIMITS = { auto: 15, manual: 30, safety: 10 }

export function createProjectStorage({ idb = null, ls = null, now = () => Date.now() } = {}) {
  const info = {
    backend: 'unknown',
    legacyPresent: false,
    legacyError: null,
    migrated: false,
    skippedStories: 0,
    droppedPassages: 0,
    corrupt: false
  }

  const readLegacyRaw = () => {
    if (!ls) return null
    try {
      return ls.getItem(LEGACY_KEY)
    } catch (e) {
      return null
    }
  }

  function parseLegacy(raw) {
    let parsed
    try {
      parsed = JSON.parse(raw)
    } catch (e) {
      info.legacyError = 'parse'
      return null
    }
    if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.story)) {
      info.legacyError = 'shape'
      return null
    }
    const story = []
    for (const rawStory of parsed.story) {
      const { story: repaired, report } = repairStory(rawStory)
      info.droppedPassages += report.droppedPassages
      if (repaired) story.push(repaired)
      else info.skippedStories += report.skipped
    }
    return {
      story,
      settings: {
        theme: parsed.theme,
        codeDarkTheme: parsed.codeDarkTheme,
        detectErrPassage: parsed.detectErrPassage,
        askInstall: parsed.askInstall
      }
    }
  }

  async function init() {
    const legacyRaw = readLegacyRaw()
    info.legacyPresent = legacyRaw !== null

    let idbOk = false
    if (idb) {
      try {
        await idb.open()
        idbOk = true
      } catch (e) {
        idbOk = false
      }
    }

    if (idbOk) {
      info.backend = 'idb'
      let record = null
      try {
        record = await idb.kvGet(PROJECT_RECORD_KEY)
      } catch (e) {
        idbOk = false
      }
      if (idbOk && record && typeof record.data === 'string') {
        let parsed = null
        try {
          parsed = JSON.parse(record.data)
        } catch (e) {
          parsed = null
        }
        if (parsed && Array.isArray(parsed.story)) return { story: parsed.story, source: 'idb' }
        // 存储内容无法解析：拒绝继续写入，避免覆盖现场
        info.corrupt = true
        return { story: [], source: 'corrupt', raw: record.data }
      }
      if (idbOk && legacyRaw !== null) {
        const legacy = parseLegacy(legacyRaw)
        if (legacy) {
          const json = JSON.stringify({ story: legacy.story })
          await idb.kvPut({ key: PROJECT_RECORD_KEY, version: 1, updatedAt: now(), data: json })
          const verify = await idb.kvGet(PROJECT_RECORD_KEY)
          if (!verify || verify.data !== json) throw new Error('migration_verification_failed')
          info.migrated = true
          return { story: legacy.story, source: 'legacy', legacySettings: legacy.settings }
        }
      }
      if (idbOk) return { story: [], source: 'empty' }
    }

    info.backend = 'localstorage'
    if (legacyRaw !== null) {
      const legacy = parseLegacy(legacyRaw)
      if (legacy) return { story: legacy.story, source: 'legacy', legacySettings: legacy.settings }
    }
    return { story: [], source: 'empty' }
  }

  // json 必须是 {"story":[...]} 形状的字符串。
  async function saveJson(json) {
    if (info.backend === 'unknown') throw new Error('storage_not_initialised')
    if (info.corrupt) throw new Error('storage_corrupt')
    if (info.backend === 'idb') {
      await idb.kvPut({ key: PROJECT_RECORD_KEY, version: 1, updatedAt: now(), data: json })
    } else if (ls) {
      ls.setItem(LEGACY_KEY, json)
    } else {
      throw new Error('storage_unavailable')
    }
  }

  const snapshotsAvailable = () => info.backend === 'idb' && !info.corrupt
  const toMeta = (s) => ({
    id: s.id,
    ifid: s.ifid,
    title: s.title,
    type: s.type,
    label: s.label || '',
    createdAt: s.createdAt,
    passageCount: s.passageCount,
    bytes: s.bytes
  })

  async function createSnapshot(story, { type = 'manual', label = '' } = {}) {
    if (!snapshotsAvailable()) throw new Error('snapshots_unavailable')
    const data = JSON.stringify(story)
    const snapshot = {
      id: now() + '-' + Math.random().toString(36).slice(2, 8),
      ifid: String(story.ifid),
      title: story.title,
      type,
      label,
      createdAt: now(),
      passageCount: Array.isArray(story.passage) ? story.passage.length : 0,
      bytes: data.length,
      data
    }
    await idb.snapshotPut(snapshot)
    const limit = SNAPSHOT_LIMITS[type]
    if (limit) {
      const sameType = (await idb.snapshotList(String(story.ifid))).filter((s) => s.type === type).sort((a, b) => b.createdAt - a.createdAt)
      if (sameType.length > limit) await idb.snapshotDelete(sameType.slice(limit).map((s) => s.id))
    }
    return toMeta(snapshot)
  }

  async function listSnapshots(ifid) {
    if (!snapshotsAvailable()) return []
    const list = await idb.snapshotList(String(ifid))
    return list.map(toMeta).sort((a, b) => b.createdAt - a.createdAt)
  }

  async function readSnapshot(id) {
    if (!snapshotsAvailable()) throw new Error('snapshots_unavailable')
    const snapshot = await idb.snapshotGet(id)
    if (!snapshot) return null
    return JSON.parse(snapshot.data)
  }

  async function deleteSnapshot(id) {
    if (!snapshotsAvailable()) throw new Error('snapshots_unavailable')
    await idb.snapshotDelete([id])
  }

  return { info, init, saveJson, createSnapshot, listSnapshots, readSnapshot, deleteSnapshot, snapshotsAvailable }
}
