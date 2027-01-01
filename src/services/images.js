// 图片占位符解析：把 "%img% 名称 %" 替换为图片的 data URL。
// 找不到对应图片时原样保留占位符（与原版一致）。

const IMG_TOKEN = /%img%[\s\S]*?%/gi

export function resolveImages(text, imageList) {
  if (typeof text !== 'string') return ''
  if (!Array.isArray(imageList) || imageList.length === 0) return text
  const byName = new Map(imageList.map((img) => [String(img.name || '').trim(), img.src]))
  return text.replace(IMG_TOKEN, (token) => {
    const name = token.split('%img%').join('').slice(0, -1).trim()
    const src = byName.get(name)
    return typeof src === 'string' && src.length > 0 ? src : token
  })
}
