// 应用会话状态：启动是否完成、是否出现无法继续的错误、自动保存与历史版本的入口。
// 由 App.vue 在启动时填充；组件只读取。

import { reactive, shallowReactive } from 'vue'

export const saveStatus = reactive({
  state: 'idle', // idle | pending | saving | saved | error
  lastSavedAt: null,
  error: null,
  pendingChanges: false
})

export const session = shallowReactive({
  ready: false,
  fatal: null,
  detail: '',
  raw: null,
  storage: null,
  history: null,
  flush: null,
  touch: null
})
