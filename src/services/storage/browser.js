// 浏览器环境下的存储实例：IndexedDB 为主，localStorage 为回退。

import * as idb from './idb.js'
import { createProjectStorage } from './index.js'

function getLocalStorage() {
  try {
    return window.localStorage
  } catch (e) {
    return null
  }
}

export const projectStorage = createProjectStorage({ idb, ls: getLocalStorage() })

export async function storageEstimate() {
  try {
    if (navigator.storage && navigator.storage.estimate) {
      const estimate = await navigator.storage.estimate()
      return { usage: estimate.usage || 0, quota: estimate.quota || 0 }
    }
  } catch (e) {
    /* 忽略：部分浏览器不支持 */
  }
  return null
}
