// 国际化：默认提供简体中文与英文，默认语言跟随系统，可手动切换。
// 只翻译界面文字；宏名、变量名等影响代码执行的内容一律不翻译。

import { createI18n } from 'vue-i18n'
import en from './locales/en.js'
import zhCN from './locales/zh-CN.js'

export const SUPPORTED_LOCALES = ['zh-CN', 'en']

export function detectLocale() {
  const lang = (typeof navigator !== 'undefined' && (navigator.language || (navigator.languages && navigator.languages[0]))) || 'en'
  return String(lang).toLowerCase().startsWith('zh') ? 'zh-CN' : 'en'
}

export function resolveLocale(preference) {
  return SUPPORTED_LOCALES.includes(preference) ? preference : detectLocale()
}

export const i18n = createI18n({
  legacy: false,
  globalInjection: true,
  locale: 'en',
  fallbackLocale: 'en',
  messages: { en, 'zh-CN': zhCN },
  missingWarn: false,
  fallbackWarn: false
})

export function setLocale(preference) {
  const locale = resolveLocale(preference)
  i18n.global.locale.value = locale
  if (typeof document !== 'undefined') document.documentElement.lang = locale
  return locale
}

// 供模块（非组件）使用的翻译函数。
export const t = (key, params) => i18n.global.t(key, params)
