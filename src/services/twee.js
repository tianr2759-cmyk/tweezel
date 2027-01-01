// Twee 3 的解析与序列化（纯函数）。
// 相对原版的修正：
//   1. 只把行首的 "::" 识别为段落头（原版在任意位置切分，正文中出现 "::" 会破坏内容）。
//   2. 段落正文去掉结尾多余空行，使"导出→导入→再导出"结果稳定（原版每轮会多出空行）。
//   3. 行尾统一为 \n（与编辑器内部一致）。
//   4. 导入前做结构检查，不再静默产生空工程或无效起始段落。

import { DEFAULT_STORY_FORMAT, DEFAULT_USER_SCRIPT, DEFAULT_USER_STYLE, generateIfid } from './storyModel.js'
import { resolveImages } from './images.js'
import { STORY_FORMATS } from './storyFormats.js'

const SPECIAL = {
  StoryTitle: 'title',
  StoryData: 'data',
  StoryScript: 'script',
  StoryStylesheet: 'stylesheet'
}

function parseHeader(rest) {
  const cut = rest.search(/[[{]/)
  const name = (cut === -1 ? rest : rest.slice(0, cut)).trim()
  const tags = []
  const tagRe = /\[([^\]]*)\]/g
  let m
  while ((m = tagRe.exec(rest)) !== null) tags.push(m[1].trim())
  return { name, tags: tags.filter(Boolean).join(' ') }
}

// 把格式名与版本映射到本应用内置的格式；exact 表示版本是否完全一致。
export function mapTweeFormat(name, version) {
  const n = String(name || '').toLowerCase()
  const v = String(version || '')
  const major = parseInt(v, 10)
  const exact = STORY_FORMATS.find((f) => f.name.replace(/\s+\d+$/, '').toLowerCase() === n && f.dir.endsWith(v))
  if (exact) return { val: exact.val, exact: true }
  if (n.includes('sugarcube')) return { val: 'sugarcube-2', exact: false }
  if (n.includes('harlowe')) return { val: major >= 3 ? 'harlowe-3' : 'harlowe-2', exact: false }
  if (n.includes('chapbook')) return { val: major >= 2 ? 'chapbook-2' : 'chapbook-1', exact: false }
  if (n.includes('snowman')) return { val: major >= 2 ? 'snowman-2' : 'snowman-1', exact: false }
  return { val: DEFAULT_STORY_FORMAT, exact: false, unknown: true }
}

export function parseTwee(text) {
  if (typeof text !== 'string') return { ok: false, error: { code: 'not_text' } }
  const warnings = []
  const lines = text.replace(/^\uFEFF/, '').split(/\r\n|\r|\n/)
  const blocks = []
  let current = null
  for (const line of lines) {
    if (line.startsWith('::')) {
      current = { header: parseHeader(line.slice(2)), body: [] }
      blocks.push(current)
    } else if (current) {
      current.body.push(line)
    }
  }

  const story = {
    title: '',
    ifid: '',
    startNode: '',
    userStyle: '',
    userScript: '',
    storyformats: DEFAULT_STORY_FORMAT,
    imageList: [],
    customFormatUrl: '',
    passage: []
  }
  let startName = null
  let hasScript = false
  let hasStyle = false

  for (const block of blocks) {
    const { name, tags } = block.header
    const body = block.body.join('\n').replace(/[\n]+$/, '')
    const tagList = tags.split(' ').filter(Boolean)
    const kind = SPECIAL[name] || (tagList.includes('script') ? 'script' : tagList.includes('stylesheet') ? 'stylesheet' : null)
    if (kind === 'title') {
      story.title = body.trim()
    } else if (kind === 'data') {
      try {
        const data = JSON.parse(body)
        if (data && typeof data === 'object') {
          if (typeof data.ifid === 'string') story.ifid = data.ifid
          if (typeof data.start === 'string') startName = data.start
          if (typeof data.format === 'string') {
            const mapped = mapTweeFormat(data.format, data['format-version'])
            story.storyformats = mapped.val
            if (!mapped.exact) warnings.push({ code: 'format_changed', from: `${data.format} ${data['format-version'] || ''}`.trim(), to: mapped.val })
          }
        } else {
          warnings.push({ code: 'story_data_invalid' })
        }
      } catch (e) {
        warnings.push({ code: 'story_data_invalid' })
      }
    } else if (kind === 'script') {
      story.userScript = body
      hasScript = true
    } else if (kind === 'stylesheet') {
      story.userStyle = body
      hasStyle = true
    } else if (name.length > 0) {
      story.passage.push({ name, pid: String(story.passage.length + 1), tags, data: body })
    } else {
      warnings.push({ code: 'empty_name' })
    }
  }

  if (story.passage.length === 0) return { ok: false, error: { code: 'no_passages' } }
  if (!story.title) {
    story.title = story.passage[0].name
    warnings.push({ code: 'title_missing' })
  }
  if (!story.ifid) {
    story.ifid = generateIfid()
    warnings.push({ code: 'ifid_missing' })
  }
  if (!hasScript) story.userScript = DEFAULT_USER_SCRIPT
  if (!hasStyle) story.userStyle = DEFAULT_USER_STYLE

  const startPassage = story.passage.find((p) => p.name === startName)
  if (startPassage) {
    story.startNode = startPassage.pid
  } else {
    story.startNode = story.passage[0].pid
    if (startName) warnings.push({ code: 'start_missing', name: startName })
  }

  return { ok: true, story, warnings }
}

// format: { name, version }，取自当前故事格式。
export function serializeTwee(story, format) {
  const passages = Array.isArray(story.passage) ? story.passage : []
  const startPassage = passages.find((p) => String(p.pid) === String(story.startNode)) || passages[0]
  const blocks = []
  blocks.push(`:: StoryTitle\n${story.title}\n`)
  blocks.push(`:: StoryData\n${JSON.stringify({
    ifid: story.ifid,
    format: format.name,
    'format-version': format.version,
    start: startPassage ? startPassage.name : '',
    zoom: 1
  }, null, 2)}\n`)
  let x = 0
  let y = 0
  for (const p of passages) {
    const tags = p.tags && p.tags.length > 0 ? ` [${p.tags}] ` : ''
    blocks.push(`:: ${p.name}${tags}{"position":"${x},${y}","size":"100,100"}\n${resolveImages(p.data, story.imageList)}\n`)
    if (x === 2000) {
      x = 0
      y += 100
    } else {
      x += 100
    }
  }
  blocks.push(`:: StoryScript [script]\n${story.userScript || ''}\n`)
  blocks.push(`:: StoryStylesheet [stylesheet]\n${story.userStyle || ''}\n`)
  return blocks.join('\n\n')
}
