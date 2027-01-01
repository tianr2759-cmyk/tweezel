// 历史版本策略：定时自动版本、手动版本、破坏性操作前的保护版本，以及恢复。
// 版本数据由存储层保存；这里只负责"什么时候创建"和"如何恢复"。

export const AUTO_SNAPSHOT_INTERVAL = 15 * 60 * 1000

export function createHistory(storage, { interval = AUTO_SNAPSHOT_INTERVAL, now = () => Date.now() } = {}) {
  const lastChecked = new Map()

  async function snapshot(story, options) {
    return storage.createSnapshot(story, options)
  }

  // 每次保存成功后调用：距上次检查超过间隔时，比较最近一个自动版本，内容不同才新建。
  async function maybeAutoSnapshot(story) {
    if (!storage.snapshotsAvailable()) return null
    const ifid = String(story.ifid)
    const last = lastChecked.get(ifid) || 0
    if (now() - last < interval) return null
    lastChecked.set(ifid, now())
    try {
      const list = await storage.listSnapshots(ifid)
      const latest = list[0]
      // 还没有任何版本，或最新版本（手动、保护、自动）还很新：不创建，避免与刚保存的版本重复。
      if (!latest || now() - latest.createdAt < interval) return null
      const previous = await storage.readSnapshot(latest.id)
      if (previous && JSON.stringify(previous) === JSON.stringify(story)) return null
      return await storage.createSnapshot(story, { type: 'auto' })
    } catch (e) {
      return null
    }
  }

  // 恢复：先为当前状态创建保护版本，再替换。失败时抛出错误，工程保持不变。
  async function restore(store, snapshotId, { label = '' } = {}) {
    const snapshot = await storage.readSnapshot(snapshotId)
    if (!snapshot) throw new Error('snapshot_not_found')
    const index = store.story.findIndex((s) => s.ifid === snapshot.ifid)
    if (index === -1) throw new Error('story_not_found')
    await storage.createSnapshot(store.story[index], { type: 'safety', label })
    store.story[index] = snapshot
    return snapshot
  }

  return { snapshot, maybeAutoSnapshot, restore }
}
