// 应用与编辑器设置。与工程数据分开存放（localStorage 键 tweezel-settings）。
// 编辑器显示设置只影响显示，不改变任何文本内容。

import { defineStore } from 'pinia'
import { DEFAULT_TOOLBAR, normalizeToolbar } from '@/services/toolbar'
import { DEFAULT_CHECK_CONFIG } from '@/services/checkGenerator'
import { EXAMPLE_TEMPLATES } from '@/services/snippets'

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
  lineNumbers: false,
  mode: 'story'
}

const seedTemplates = () => EXAMPLE_TEMPLATES.map((item) => ({
  id: item.id,
  name: item.name['zh-CN'],
  nameEn: item.name.en,
  template: item.template,
  example: true
}))

const newId = (prefix) => prefix + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6)

export const useSettings = defineStore('settings', {
  state: () => ({
    initialized: false,
    locale: 'auto',
    theme: 'business',
    codeDarkTheme: true,
    detectErrPassage: true,
    askInstall: true,
    editor: { ...DEFAULT_EDITOR },
    toolbar: { ...DEFAULT_TOOLBAR },
    checkConfig: { ...DEFAULT_CHECK_CONFIG },
    templates: [],
    templatesSeeded: false
  }),
  actions: {
    // 首次运行时继承旧版本保存在状态库里的设置。
    applyLegacy(legacy) {
      if (legacy) {
        if (typeof legacy.theme === 'string') this.theme = legacy.theme
        if (typeof legacy.codeDarkTheme === 'boolean') this.codeDarkTheme = legacy.codeDarkTheme
        if (typeof legacy.detectErrPassage === 'boolean') this.detectErrPassage = legacy.detectErrPassage
        if (typeof legacy.askInstall === 'boolean') this.askInstall = legacy.askInstall
      }
      this.initialized = true
    },
    // 补齐旧版本设置里没有的字段；示例模板只播种一次，之后以用户修改为准。
    ensureDefaults() {
      this.editor = { ...DEFAULT_EDITOR, ...this.editor }
      if (this.editor.mode !== 'code') this.editor.mode = 'story'
      this.toolbar = normalizeToolbar(this.toolbar)
      this.checkConfig = { ...DEFAULT_CHECK_CONFIG, ...this.checkConfig, branchTags: { ...DEFAULT_CHECK_CONFIG.branchTags, ...(this.checkConfig.branchTags || {}) } }
      if (!this.templatesSeeded) {
        this.templates = seedTemplates()
        this.templatesSeeded = true
      }
    },
    resetEditor() {
      const mode = this.editor.mode
      this.editor = { ...DEFAULT_EDITOR, mode }
    },
    addTemplate({ name, template }) {
      const item = { id: newId('tpl-'), name: String(name || '').trim(), template: String(template || ''), example: false }
      this.templates.push(item)
      return item
    },
    updateTemplate(id, patch) {
      const item = this.templates.find((t) => t.id === id)
      if (!item) return
      if (patch.name !== undefined) item.name = String(patch.name).trim()
      if (patch.template !== undefined) item.template = String(patch.template)
      if (item.name) item.example = false
    },
    removeTemplate(id) {
      this.templates = this.templates.filter((t) => t.id !== id)
    },
    resetTemplates() {
      this.templates = seedTemplates()
    },
    importTemplates(list) {
      let added = 0
      for (const raw of Array.isArray(list) ? list : []) {
        if (!raw || typeof raw !== 'object') continue
        const name = String(raw.name || '').trim()
        const template = String(raw.template || '')
        if (!name || !template) continue
        const existing = this.templates.find((t) => t.id === raw.id)
        if (existing) {
          existing.name = name
          existing.template = template
          existing.example = false
        } else {
          this.templates.push({ id: String(raw.id || newId('tpl-')), name, nameEn: raw.nameEn ? String(raw.nameEn) : undefined, template, example: false })
        }
        added++
      }
      return added
    },
    resetCheckConfig() {
      this.checkConfig = { ...DEFAULT_CHECK_CONFIG, branchTags: { ...DEFAULT_CHECK_CONFIG.branchTags } }
    }
  },
  persist: { key: 'tweezel-settings' }
})
