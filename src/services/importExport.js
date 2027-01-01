// 备份文件的解析、校验与合并（纯函数）。导入前先完整校验，校验失败时返回错误，不产生任何副作用。

import { validateStory, normalizeStory } from './storyModel.js'
import { parseTwee } from './twee.js'

// 备份文件：单个工程对象，或工程数组。
export function parseBackup(text) {
  let data
  try {
    data = JSON.parse(text)
  } catch (e) {
    return { ok: false, error: { code: 'not_json' } }
  }
  const isArray = Array.isArray(data)
  const list = isArray ? data : [data]
  if (list.length === 0) return { ok: false, error: { code: 'empty' } }
  const stories = []
  const warnings = []
  for (let i = 0; i < list.length; i++) {
    const result = validateStory(list[i])
    if (!result.ok) return { ok: false, error: { code: 'invalid', index: isArray ? i : null, errors: result.errors } }
    for (const w of result.warnings) warnings.push({ ...w, index: isArray ? i : null })
    stories.push(normalizeStory(list[i]))
  }
  return { ok: true, stories, warnings }
}

export function parseTweeFile(text) {
  const result = parseTwee(text)
  if (!result.ok) return result
  const validation = validateStory(result.story)
  if (!validation.ok) return { ok: false, error: { code: 'invalid', index: null, errors: validation.errors } }
  return { ok: true, stories: [normalizeStory(result.story)], warnings: result.warnings }
}

// 合并：IFID 相同的工程被替换，其余追加。返回新数组，不修改传入的数组。
export function mergeStories(existing, incoming) {
  const stories = existing.slice()
  const replaced = []
  for (const story of incoming) {
    const index = stories.findIndex((s) => s.ifid === story.ifid)
    if (index === -1) {
      stories.push(story)
    } else {
      stories[index] = story
      if (!replaced.includes(story.ifid)) replaced.push(story.ifid)
    }
  }
  return { stories, replaced }
}
