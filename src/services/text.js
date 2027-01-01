// 搜索用的大小写与空白归一化（与原版搜索行为一致）。

export const compact = (value) => String(value == null ? '' : value).toLowerCase().replace(/\s+/g, '')

export function formatBytes(bytes) {
  const n = Number(bytes) || 0
  if (n >= 1073741824) return (n / 1073741824).toFixed(1) + ' GB'
  if (n >= 1048576) return (n / 1048576).toFixed(1) + ' MB'
  if (n >= 1024) return Math.round(n / 1024) + ' KB'
  return n + ' B'
}
