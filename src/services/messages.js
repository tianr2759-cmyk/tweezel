// 把校验错误与警告翻译成用户可读的句子。

import { t } from '@/i18n'
import { getFormatDef } from '@/services/storyFormats'

export function describeValidationErrors(errors) {
  return (errors || []).slice(0, 3).map((e) => t('validate.' + e.code, { index: (e.index ?? 0) + 1 })).join(' / ')
}

export function describeWarnings(warnings, stories = []) {
  return (warnings || []).slice(0, 4).map((w) => {
    const params = { ...w }
    if (w.code === 'format_changed') {
      const def = getFormatDef(w.to)
      params.to = def ? def.name : w.to
    }
    const project = w.index != null ? stories[w.index] : null
    const prefix = project ? project.title + ': ' : ''
    return prefix + t('warning.' + w.code, params)
  }).join(' / ')
}
