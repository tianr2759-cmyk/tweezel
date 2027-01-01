// 全局确认弹窗的状态。任何地方都可以 await confirm({...}) 取得用户的选择。

import { reactive } from 'vue'

const state = reactive({
  open: false,
  title: '',
  message: '',
  confirmText: '',
  cancelText: '',
  danger: false,
  resolve: null
})

export function confirm(options = {}) {
  return new Promise((resolve) => {
    Object.assign(state, {
      open: true,
      title: options.title || '',
      message: options.message || '',
      confirmText: options.confirmText || '',
      cancelText: options.cancelText || '',
      danger: !!options.danger,
      resolve
    })
  })
}

export function settleConfirm(result) {
  const resolve = state.resolve
  state.open = false
  state.resolve = null
  if (resolve) resolve(result)
}

export function useConfirm() {
  return { state, confirm, settle: settleConfirm }
}
