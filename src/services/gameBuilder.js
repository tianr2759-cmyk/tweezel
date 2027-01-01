// 把故事数据编译成可独立运行的 HTML（纯函数）。
// 输出结构与原版一致：<tw-storydata> 写入格式 source 的 {{STORY_DATA}} 占位符。
// 相对原版的修正：
//   1. 先拼接段落再组装，避免原版在循环内反复拼接整段字符串（大型工程下是 O(n²)）。
//   2. 替换使用函数形式，正文中的 "$&"、"$1" 等不会被当作替换模式。
//   3. 属性值做 HTML 转义；脚本与样式中的 "</script"、"</style" 被中和，避免导出文件被截断。
//   4. 工程名按 JS 字符串转义（SugarCube 会在脚本字符串中使用工程名）。

import { APP_VERSION } from '../version.js'
import { resolveImages } from './images.js'

export function escapeAttribute(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
}

export function escapePassageText(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
}

// 把 "</script" 之类的结束标签写成 "<\/script"：JS 字符串的值不变，但 HTML 解析器不会在此处结束元素。保留原有大小写。
const neutraliseCloseTag = (value, tag) =>
  String(value == null ? '' : value).replace(new RegExp('</' + tag, 'gi'), (m) => '<' + '\\' + '/' + m.slice(2))

export function escapeStoryName(value) {
  const escaped = String(value == null ? '' : value)
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"')
    .replace(/\r/g, '\\r')
    .replace(/\n/g, '\\n')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029')
  return neutraliseCloseTag(neutraliseCloseTag(escaped, 'script'), 'title')
}

const safeScript = (value) => neutraliseCloseTag(value, 'script')
const safeStyle = (value) => neutraliseCloseTag(value, 'style')

export function buildStoryDataHtml(story, format) {
  const passages = Array.isArray(story.passage) ? story.passage : []
  const parts = []
  parts.push(
    '<tw-storydata name="' + escapeAttribute(story.title) +
    '" startnode="' + escapeAttribute(story.startNode) +
    '" creator="TweezeL" creator-version="' + APP_VERSION +
    '" ifid="' + escapeAttribute(story.ifid) +
    '" zoom="1" format="' + escapeAttribute(format.name) +
    '" format-version="' + escapeAttribute(format.version) +
    '" options="" hidden>'
  )
  parts.push('<style role="stylesheet" id="twine-user-stylesheet" type="text/twine-css">' + safeStyle(story.userStyle) + '</style>')
  parts.push('<script role="script" id="twine-user-script" type="text/twine-javascript">' + safeScript(story.userScript) + '</script>')
  for (const p of passages) {
    parts.push(
      '<tw-passagedata pid="' + escapeAttribute(p.pid) +
      '" name="' + escapeAttribute(p.name) +
      '" tags="' + escapeAttribute(p.tags || '') +
      '" position="100,100" size="100,100">' +
      escapePassageText(resolveImages(p.data, story.imageList)) +
      '</tw-passagedata>'
    )
  }
  parts.push('</tw-storydata>')
  return parts.join('')
}

export function buildGameHtml(story, format) {
  const storyData = buildStoryDataHtml(story, format)
  return String(format.source)
    .replace(/\{\{STORY_NAME\}\}/g, () => escapeStoryName(story.title))
    .replace(/\{\{STORY_DATA\}\}/g, () => storyData)
}
