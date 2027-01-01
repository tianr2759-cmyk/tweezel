// 运行：npm run test:unit
import { test } from 'node:test'
import assert from 'node:assert/strict'
import en from '../../src/i18n/locales/en.js'
import zhCN from '../../src/i18n/locales/zh-CN.js'

function flatten(obj, prefix = '') {
  const out = []
  for (const [key, value] of Object.entries(obj)) {
    const path = prefix ? prefix + '.' + key : key
    if (value && typeof value === 'object') out.push(...flatten(value, path))
    else out.push(path)
  }
  return out.sort()
}

test('中英文目录的键完全一致', () => {
  assert.deepEqual(flatten(zhCN), flatten(en))
})

test('没有空字符串', () => {
  for (const [name, locale] of [['en', en], ['zh-CN', zhCN]]) {
    const walk = (obj, path) => {
      for (const [key, value] of Object.entries(obj)) {
        const p = path ? path + '.' + key : key
        if (value && typeof value === 'object') walk(value, p)
        else assert.ok(typeof value === 'string' && value.length > 0, name + ':' + p)
      }
    }
    walk(locale, '')
  }
})

test('中文目录不含英文界面残留（格式名与标识符除外）', () => {
  const allowed = /^(settings\.langEn|global\.tabJs|global\.tabCss|app\.name|settings\.langZh)$/
  for (const path of flatten(zhCN)) {
    if (allowed.test(path)) continue
    // 去掉占位符、HTML 标签与网址后再检查
    const value = path.split('.').reduce((o, k) => o[k], zhCN).replace(/\{[^}]*\}/g, '').replace(/<[^>]*>/g, '').replace(/https?:\/\/\S+/g, '').replace(/[（(][A-Z/ ]+[）)]/g, '')
    assert.ok(!/\b(the|and|your|is|to)\b/i.test(value), path + ': ' + value)
  }
})
