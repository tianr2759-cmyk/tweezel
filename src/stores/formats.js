// 故事格式的按需加载与缓存。格式文件随应用分发，离线可用。
// 缓存本身不进入响应式系统；status/errors 用于界面显示加载状态。

import { defineStore } from 'pinia'
import { getFormatDef, formatUrl, parseFormatSource, CUSTOM_FORMAT } from '@/services/storyFormats'

const cache = new Map()
const inflight = new Map()

export const useFormats = defineStore('formats', {
  state: () => ({
    status: {},
    errors: {}
  }),
  actions: {
    peek(val) {
      return cache.get(val) || null
    },
    // 加载内置格式（val 为目录中的格式标识）或自定义格式（val 为 custom，customUrl 为地址）。
    async load(val, customUrl) {
      const key = val === CUSTOM_FORMAT ? 'custom:' + String(customUrl || '') : val
      if (cache.has(key)) return cache.get(key)
      if (inflight.has(key)) return inflight.get(key)
      const def = val === CUSTOM_FORMAT ? null : getFormatDef(val)
      if (val !== CUSTOM_FORMAT && !def) throw new Error('unknown_format')
      if (val === CUSTOM_FORMAT && !customUrl) throw new Error('missing_format_url')
      this.status[key] = 'loading'
      const task = (async () => {
        try {
          const url = def ? formatUrl(def, process.env.BASE_URL) : customUrl
          const response = await fetch(url)
          if (!response.ok) throw new Error('http_' + response.status)
          const parsed = parseFormatSource(await response.text())
          cache.set(key, parsed)
          this.status[key] = 'ready'
          delete this.errors[key]
          return parsed
        } catch (e) {
          this.status[key] = 'error'
          this.errors[key] = String((e && e.message) || e)
          throw e
        } finally {
          inflight.delete(key)
        }
      })()
      inflight.set(key, task)
      return task
    }
  }
})
