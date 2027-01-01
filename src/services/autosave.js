// 自动保存控制器。
// - 只读取状态库，从不写回，因此不会在输入过程中重置编辑器或打断组合输入。
// - 改动由调用方显式标记（touch，O(1)），不在每次输入时深度遍历整个工程。
// - 写入前比较内容：内容没有变化就不写，状态指示也不会闪烁。
// - 兜底：用户近期有操作时，每隔一段时间检查一次；页面隐藏、关闭、卸载时立即检查。
//   即使某处漏掉了标记，最多延迟一个检查周期，关闭页面时也会落盘。

import { reactive } from 'vue'

export function describeSaveError(error) {
  const name = error && error.name
  const message = error && error.message
  if (name === 'QuotaExceededError' || name === 'NS_ERROR_DOM_QUOTA_REACHED' || /quota/i.test(String(message))) return 'quota'
  if (message === 'storage_corrupt') return 'corrupt'
  if (message === 'storage_unavailable') return 'unavailable'
  return 'unknown'
}

export function createAutosave(store, storage, {
  delay = 500,
  pollInterval = 10000,
  activityWindow = 30000,
  onSaved = null,
  status: providedStatus = null,
  initialJson = null
} = {}) {
  const status = providedStatus || reactive({
    state: 'idle', // idle | pending | saving | saved | error
    lastSavedAt: null,
    error: null,
    pendingChanges: false
  })
  let timer = null
  let running = false
  let queued = false
  let stopped = false
  let lastActivity = 0
  // 启动时已从存储中读出的内容视为已保存：内容没有变化时（例如直接关闭页面）不会写入。
  let lastSavedJson = initialJson

  async function flush() {
    if (timer) {
      clearTimeout(timer)
      timer = null
    }
    if (stopped) return false
    if (running) {
      queued = true
      return false
    }
    running = true
    try {
      const json = JSON.stringify({ story: store.story })
      if (json === lastSavedJson) {
        status.pendingChanges = false
        if (status.state === 'pending' || status.state === 'saving') status.state = 'saved'
        return true
      }
      status.state = 'saving'
      await storage.saveJson(json)
      lastSavedJson = json
      status.error = null
      status.lastSavedAt = Date.now()
      status.pendingChanges = false
      status.state = 'saved'
      if (onSaved) onSaved()
      return true
    } catch (e) {
      status.state = 'error'
      status.error = describeSaveError(e)
      return false
    } finally {
      running = false
      if (queued) {
        queued = false
        schedule()
      }
    }
  }

  function schedule() {
    if (stopped) return
    status.pendingChanges = true
    if (status.state !== 'saving') status.state = 'pending'
    if (timer) clearTimeout(timer)
    timer = setTimeout(flush, delay)
  }

  const hasWindow = typeof window !== 'undefined'
  const onActivity = () => {
    lastActivity = Date.now()
  }
  const onVisibility = () => {
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') flush()
  }
  const onPageHide = () => {
    flush()
  }
  const poll = hasWindow ? setInterval(() => {
    if (!document.hidden && Date.now() - lastActivity < activityWindow) flush()
  }, pollInterval) : null
  if (hasWindow) {
    for (const type of ['input', 'keydown', 'pointerdown']) window.addEventListener(type, onActivity, true)
    window.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('pagehide', onPageHide)
    window.addEventListener('beforeunload', onPageHide)
  }

  function stop() {
    stopped = true
    if (timer) clearTimeout(timer)
    timer = null
    if (poll) clearInterval(poll)
    if (hasWindow) {
      for (const type of ['input', 'keydown', 'pointerdown']) window.removeEventListener(type, onActivity, true)
      window.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('pagehide', onPageHide)
      window.removeEventListener('beforeunload', onPageHide)
    }
  }

  return { status, flush, touch: schedule, schedule, stop }
}
