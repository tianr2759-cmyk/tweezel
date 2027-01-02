// 段落的编辑器元数据：颜色分类的取值。分组是自由文本。
// 这些字段只用于编辑阶段，不进入导出的游戏与 Twee。

export const PASSAGE_COLORS = [
  { value: 'red', hex: '#ef4444' },
  { value: 'orange', hex: '#f97316' },
  { value: 'yellow', hex: '#eab308' },
  { value: 'green', hex: '#22c55e' },
  { value: 'blue', hex: '#3b82f6' },
  { value: 'purple', hex: '#a855f7' },
  { value: 'gray', hex: '#6b7280' }
]

export function colorHex(value) {
  const found = PASSAGE_COLORS.find((color) => color.value === value)
  return found ? found.hex : ''
}