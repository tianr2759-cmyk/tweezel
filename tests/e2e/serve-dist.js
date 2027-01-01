// 静态托管 dist（按 /tweezel/ 路径），用于生产构建的冒烟测试。
// 用法：node tests/e2e/serve-dist.js      默认端口 8090
const http = require('http')
const fs = require('fs')
const path = require('path')

const DIST = path.join(__dirname, '..', '..', 'dist')
const BASE = '/tweezel/'
const PORT = Number(process.env.PORT || 8090)
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8'
}

const send = (res, status, type, body) => {
  res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-cache' })
  res.end(body)
}

http.createServer((req, res) => {
  const pathname = decodeURIComponent(req.url.split('?')[0])
  if (!pathname.startsWith(BASE)) return send(res, 404, TYPES['.txt'], 'not found')
  let rel = pathname.slice(BASE.length)
  if (rel === '' || rel.endsWith('/')) rel += 'index.html'
  const file = path.join(DIST, rel)
  if (!file.startsWith(DIST)) return send(res, 403, TYPES['.txt'], 'forbidden')
  fs.readFile(file, (error, data) => {
    if (!error) return send(res, 200, TYPES[path.extname(file)] || 'application/octet-stream', data)
    // 单页应用回退
    fs.readFile(path.join(DIST, 'index.html'), (fallbackError, html) => {
      if (fallbackError) return send(res, 404, TYPES['.txt'], 'not found')
      send(res, 200, TYPES['.html'], html)
    })
  })
}).listen(PORT, () => console.log('serving dist on http://localhost:' + PORT + BASE))
