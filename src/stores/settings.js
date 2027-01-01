// 应用与编辑器设置。与工程数据分开存放（localStorage 键 tweezel-settings）。
// 编辑器显示设置只影响显示，不改变任何文本内容。

import { defineStore } from 'pinia'

export const FONT_FAMILIES = ['sans', 'serif', 'mono']
export const FONT_SIZE = { min: 12, max: 28, step: 1 }
export const LINE_HEIGHT = { min: 1.2, max: 2.4, step: 0.1 }

export const DEFAULT_EDITOR = {
  wrapStory: true,
  wrapJs: false,
  wrapCss: false,
  fontFamily: 'sans',
  fontSize: 16,
  lineHeight: 1.7,
  lineNumbers: false
}

export const useSettings = defineStore('settings', {
  state: () => ({
    initialized: false,
    locale: 'auto',
    theme: 'business',
    codeDarkTheme: true,
    detectErrPassage: true,
    askInstall: true,
    editor: { ...DEFAULT_EDITOR }
  }),
  actions: {
    // 首次运行时继承旧版本保存在状态库里的设置。
    applyLegacy(legacy) {
      if (!legacy) {
        this.initialized = true
        return
      }
      if (typeof legacy.theme === 'string') this.theme = legacy.theme
      if (typeof legacy.codeDarkTheme === 'boolean') this.codeDarkTheme = legacy.codeDarkTheme
      if (typeof legacy.detectErrPassage === 'boolean') this.detectErrPassage = legacy.detectErrPassage
      if (typeof legacy.askInstall === 'boolean') this.askInstall = legacy.askInstall
      this.initialized = true
    },
    resetEditor() {
      this.editor = { ...DEFAULT_EDITOR }
    }
  },
  persist: { key: 'tweezel-settings' }
})
