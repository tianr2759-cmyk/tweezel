// 取得原版 TweezeL 固定使用的故事格式文件（twinejs 仓库指定提交），并做完整性校验。
// 主来源：GitHub API 的 blob（权威，含 blob SHA）；交叉校验：jsDelivr 提供的同一文件。
// 已存在且哈希一致的文件会被跳过，可重复执行。用法：node scripts/fetch-story-formats.mjs
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const OUT = path.join(ROOT, 'public', 'story-formats')
const SOURCES_FILE = path.join(OUT, 'SOURCES.json')

// 与原版 src/App.vue 中硬编码的地址一致（提交哈希与目录名逐项对应）
const FORMATS = [
  { dir: 'chapbook-2.2.0', commit: '911d18bc4994f1648137da4cacb66fced9086f6f' },
  { dir: 'chapbook-1.2.3', commit: 'dc8aaeae7c3c279e12f04f74093e315027b8e15d' },
  { dir: 'harlowe-3.3.9', commit: '60c3cadc308ec9ceafb0406c5c1ef58eaa828d2e' },
  { dir: 'harlowe-2.1.0', commit: '28074261074cf22e46779c0efc2442afe015b74c' },
  { dir: 'snowman-2.0.2', commit: 'dd79dc7073115b1acfc82f25dace9838c241e056' },
  { dir: 'snowman-1.4.0', commit: 'dd79dc7073115b1acfc82f25dace9838c241e056' },
  { dir: 'sugarcube-2.37.3', commit: 'b2f8717bde8f0ef16ca78d9b99b6139c3bd05321' }
]

const gitBlobSha = (buf) =>
  crypto.createHash('sha1').update(Buffer.concat([Buffer.from(`blob ${buf.length}\0`), buf])).digest('hex')

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

async function request(url, as) {
  let lastError
  for (let attempt = 1; attempt <= 4; attempt++) {
    try {
      const res = await fetch(url, { headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'tweezel-format-fetch' } })
      if (!res.ok) throw new Error(`HTTP ${res.status} ${url}`)
      return as === 'json' ? await res.json() : Buffer.from(await res.arrayBuffer())
    } catch (e) {
      lastError = e
      console.warn(`  retry ${attempt}/4 ${url}: ${e.message}`)
      await sleep(attempt * 2000)
    }
  }
  throw lastError
}

const describe = (text) => ({
  name: (text.match(/"name":\s*"([^"]+)"/) || [])[1] || null,
  version: (text.match(/"version":\s*"([^"]+)"/) || [])[1] || null,
  author: (text.match(/"author":\s*"([^"]+)"/) || [])[1] || null,
  license: (text.match(/"license":\s*"([^"]+)"/) || [])[1] || null,
  homepage: (text.match(/"url":\s*"([^"]+)"/) || [])[1] || null
})

fs.mkdirSync(OUT, { recursive: true })
const previous = new Map()
if (fs.existsSync(SOURCES_FILE)) {
  try {
    for (const s of JSON.parse(fs.readFileSync(SOURCES_FILE, 'utf8')).formats) previous.set(s.dir, s)
  } catch (e) {
    console.warn('SOURCES.json unreadable, rebuilding')
  }
}

const sources = []
for (const f of FORMATS) {
  const file = path.join(OUT, f.dir, 'format.js')
  const repoPath = `public/story-formats/${f.dir}/format.js`
  const old = previous.get(f.dir)

  if (old && old.commit === f.commit && fs.existsSync(file) && gitBlobSha(fs.readFileSync(file)) === old.blobSha) {
    sources.push(old)
    console.log(`SKIP ${f.dir} (already verified)`)
    continue
  }

  const listing = await request(`https://api.github.com/repos/klembot/twinejs/contents/public/story-formats/${f.dir}?ref=${f.commit}`, 'json')
  const entry = Array.isArray(listing) ? listing.find((e) => e.name === 'format.js' && e.type === 'file') : null
  if (!entry) throw new Error(`format.js not found: ${repoPath} @ ${f.commit}`)

  const blob = await request(`https://api.github.com/repos/klembot/twinejs/git/blobs/${entry.sha}`, 'json')
  const buf = Buffer.from(blob.content, blob.encoding === 'base64' ? 'base64' : 'utf8')
  const sha = gitBlobSha(buf)
  if (sha !== entry.sha) throw new Error(`blob sha mismatch for ${repoPath}: ${sha} != ${entry.sha}`)

  let crossChecked = false
  try {
    const mirror = await request(`https://cdn.jsdelivr.net/gh/klembot/twinejs@${f.commit}/${repoPath}`, 'buffer')
    crossChecked = gitBlobSha(mirror) === entry.sha
  } catch (e) {
    console.warn(`  cross-check skipped for ${f.dir}: ${e.message}`)
  }

  fs.mkdirSync(path.join(OUT, f.dir), { recursive: true })
  fs.writeFileSync(file, buf)
  sources.push({
    dir: f.dir,
    ...describe(buf.toString('utf8')),
    repository: 'https://github.com/klembot/twinejs',
    commit: f.commit,
    path: repoPath,
    blobSha: entry.sha,
    sha256: crypto.createHash('sha256').update(buf).digest('hex'),
    bytes: buf.length,
    crossChecked,
    fetchedAt: new Date().toISOString()
  })
  console.log(`OK ${f.dir} ${buf.length}B sha=${entry.sha.slice(0, 10)} crossChecked=${crossChecked}`)
}

fs.writeFileSync(
  SOURCES_FILE,
  JSON.stringify({ note: '故事格式文件来源与校验记录，由 scripts/fetch-story-formats.mjs 生成。', formats: sources }, null, 2) + '\n'
)
console.log('WROTE ' + SOURCES_FILE)
