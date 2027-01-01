// 获取随应用分发的故事格式的许可证文本，并打印各格式自述中的许可证信息。
// 用法：node scripts/fetch-format-licenses.mjs
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const BASE = path.join(ROOT, 'public', 'story-formats')
const LIC = path.join(BASE, 'licenses')
const formatDirs = fs.readdirSync(BASE, { withFileTypes: true }).filter((d) => d.isDirectory() && d.name !== 'licenses').map((d) => d.name)
fs.mkdirSync(LIC, { recursive: true })

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
async function getJson(url) {
  for (let attempt = 1; attempt <= 4; attempt++) {
    try {
      const res = await fetch(url, { headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'tweezel-format-fetch' } })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      return await res.json()
    } catch (e) {
      console.warn(`  retry ${attempt}/4 ${url}: ${e.message}`)
      await sleep(attempt * 2000)
    }
  }
  throw new Error(`failed: ${url}`)
}

// 1. 各格式自述中的许可证说明
for (const dir of formatDirs) {
  const text = fs.readFileSync(path.join(BASE, dir, 'format.js'), 'utf8')
  const open = text.indexOf('(')
  const close = text.lastIndexOf(')')
  const inner = text.slice(open + 1, close)
  const setup = inner.indexOf('"setup": function(){')
  const json = JSON.parse(setup > -1 ? inner.slice(0, setup).replace(/[\s,]*$/, '') + '}' : inner)
  const desc = String(json.description || '').replace(/\s+/g, ' ')
  const lic = desc.match(/[^.]*licen[sc]e[^.]*\./i)
  const copy = String(json.source || '').match(/.{0,80}(copyright|\(c\)|©).{0,80}/i)
  console.log(`${dir}: license=${json.license || null} | desc-license=${lic ? lic[0].trim() : null} | source-copyright=${copy ? copy[0].replace(/\s+/g, ' ').trim() : null}`)
}

// 2. 许可证全文
const targets = [
  { file: 'sugarcube-2.37.3-LICENSE.txt', url: 'https://api.github.com/repos/klembot/twinejs/contents/public/story-formats/sugarcube-2.37.3/LICENSE?ref=b2f8717bde8f0ef16ca78d9b99b6139c3bd05321' },
  { file: 'chapbook-LICENSE.txt', url: 'https://api.github.com/repos/klembot/chapbook/license' },
  { file: 'snowman-LICENSE.txt', url: 'https://api.github.com/repos/videlais/snowman/license' }
]
for (const t of targets) {
  const j = await getJson(t.url)
  const text = Buffer.from(j.content, 'base64').toString('utf8')
  fs.writeFileSync(path.join(LIC, t.file), text)
  console.log(`\n== ${t.file} (${j.license ? j.license.spdx_id : 'n/a'}) ${text.length}chars`)
  console.log(text.split(/\r?\n/).slice(0, 6).join(' | '))
}
