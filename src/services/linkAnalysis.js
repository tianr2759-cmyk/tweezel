// 段落链接的静态分析：找出每个段落指向的目标，以及指向不存在段落的链接。
// 判定规则与原版"错误段落检测"保持一致（不改变原有提示结果）。
// 局限：只识别 [[...]] 形式的静态链接；动态生成的链接无法识别。

const readSquare = (data) => (data.includes('][') ? data.split('][')[0].trim() : data)

export function extractLinkTargets(text) {
  if (typeof text !== 'string') return []
  const matches = text.match(/\[\[(.*?)\]\]/g)
  if (!matches) return []
  return matches.map((raw) => {
    const inner = raw.replace(/\[\[/g, '').replace(/\]\]/g, '')
    const parts = inner.split('|')
    if (parts.length >= 2) return parts[parts.length - 1].trim()
    const only = parts[0]
    if (only.includes('<-')) return readSquare(only.split('<-')[0].trim())
    if (only.includes('->')) return readSquare(only.split('->')[1].trim())
    return only.trim()
  })
}

export function analyzePassageLinks(story) {
  const passages = (story && Array.isArray(story.passage)) ? story.passage : []
  const names = new Set(passages.map((p) => p.name))
  const byPid = new Map()
  let brokenCount = 0
  for (const p of passages) {
    const outbound = []
    const broken = []
    for (const target of extractLinkTargets(p.data)) {
      if (names.has(target)) {
        if (!outbound.includes(target)) outbound.push(target)
      } else if (!broken.includes(target)) {
        broken.push(target)
      }
    }
    byPid.set(String(p.pid), { outbound, broken })
    brokenCount += broken.length
  }
  const brokenPassages = passages.filter((p) => byPid.get(String(p.pid)).broken.length > 0).map((p) => p.name)
  return { byPid, brokenCount, brokenPassages }
}
