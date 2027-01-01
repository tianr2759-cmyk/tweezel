// 故事格式目录与格式文件解析（纯函数）。
// 格式文件随应用分发（public/story-formats），版本与原版运行时拉取的完全一致。

export const STORY_FORMATS = [
  { val: 'chapbook-2', name: 'Chapbook 2', dir: 'chapbook-2.2.0' },
  { val: 'chapbook-1', name: 'Chapbook 1', dir: 'chapbook-1.2.3' },
  { val: 'harlowe-3', name: 'Harlowe 3', dir: 'harlowe-3.3.9' },
  { val: 'harlowe-2', name: 'Harlowe 2', dir: 'harlowe-2.1.0' },
  { val: 'harlowe-1', name: 'Harlowe', dir: 'harlowe-2.1.0' },
  { val: 'snowman-2', name: 'Snowman 2', dir: 'snowman-2.0.2' },
  { val: 'snowman-1', name: 'Snowman 1', dir: 'snowman-1.4.0' },
  { val: 'sugarcube-2', name: 'SugarCube 2', dir: 'sugarcube-2.37.3' }
]

export const CUSTOM_FORMAT = 'custom'

export function getFormatDef(val) {
  return STORY_FORMATS.find((f) => f.val === val) || null
}

export function formatUrl(def, baseUrl) {
  const base = String(baseUrl || '/')
  return base.replace(/\/?$/, '/') + 'story-formats/' + def.dir + '/format.js'
}

// 解析 window.storyFormat({...}) 形式的格式文件。
// 对内置格式，输出与原版 cleaningStoryFormats 完全一致；同时容忍文件结尾的空白。
export function parseFormatSource(text) {
  if (typeof text !== 'string') throw new Error('format source is not a string')
  const src = text.replace(/^\uFEFF/, '').trim()
  const open = src.indexOf('(')
  const close = src.lastIndexOf(')')
  if (!src.startsWith('window.storyFormat') || open < 0 || close < open) {
    throw new Error('unrecognized format.js wrapper')
  }
  const inner = src.slice(open + 1, close)
  const setup = inner.indexOf('"setup": function(){')
  if (setup > -1) {
    return JSON.parse(inner.slice(0, setup).replace(/[\s,]*$/, '') + '}')
  }
  return JSON.parse(inner)
}
