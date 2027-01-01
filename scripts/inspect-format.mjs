// 检查故事格式文件的关键结构（只读）。用法：node scripts/inspect-format.mjs [目录名 ...]
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const BASE = path.join(ROOT, 'public', 'story-formats')
const dirs = process.argv.slice(2).length
  ? process.argv.slice(2)
  : fs.readdirSync(BASE, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name)

const around = (text, needle, radius = 70) => {
  const out = []
  let i = text.indexOf(needle)
  while (i !== -1 && out.length < 4) {
    out.push(text.slice(Math.max(0, i - radius), i + needle.length + radius).replace(/\s+/g, ' '))
    i = text.indexOf(needle, i + needle.length)
  }
  return out
}

for (const dir of dirs) {
  const text = fs.readFileSync(path.join(BASE, dir, 'format.js'), 'utf8')
  const pick = (re) => (text.match(re) || [])[1] || null
  const nameIdx = []
  for (const n of ['{{STORY_NAME}}', '{{STORY_DATA}}']) {
    let c = 0
    let i = text.indexOf(n)
    while (i !== -1) { c++; i = text.indexOf(n, i + n.length) }
    nameIdx.push(`${n}x${c}`)
  }
  console.log(`\n== ${dir} ${text.length}chars ${nameIdx.join(' ')}`)
  console.log(`  name=${pick(/"name":\s*"([^"]+)"/)} version=${pick(/"version":\s*"([^"]+)"/)} license=${pick(/"license":\s*"([^"]+)"/)}`)
  console.log(`  author=${pick(/"author":\s*"([^"]+)"/)} url=${pick(/"url":\s*"([^"]+)"/)}`)
  console.log(`  startsWithWindowStoryFormat=${text.trimStart().startsWith('window.storyFormat(')} endsWith=${JSON.stringify(text.trimEnd().slice(-3))} hasSetupFn=${text.includes('"setup": function(){')}`)
  console.log(`  STORY_NAME ctx: ${JSON.stringify(around(text, '{{STORY_NAME}}'))}`)
  console.log(`  STORY_DATA ctx: ${JSON.stringify(around(text, '{{STORY_DATA}}', 40))}`)
}
