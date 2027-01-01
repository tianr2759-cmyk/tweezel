// 视口高度跟踪：把根容器高度设为"实际可见高度"。
// 软键盘弹出时 visualViewport 会变矮，根容器随之收缩，编辑区与工具栏不会被键盘遮住。

import { ref } from 'vue'

export const appHeight = ref(typeof window !== 'undefined' ? window.innerHeight : 0)

export function startViewportTracking() {
  const vv = window.visualViewport
  const update = () => {
    // 双指缩放时不要把缩放后的视觉高度当成布局高度
    const visible = vv && Math.abs(vv.scale - 1) < 0.02 ? vv.height : window.innerHeight
    appHeight.value = Math.round(visible)
  }
  window.addEventListener('resize', update)
  window.addEventListener('orientationchange', update)
  if (vv) {
    vv.addEventListener('resize', update)
    vv.addEventListener('scroll', update)
  }
  update()
  return () => {
    window.removeEventListener('resize', update)
    window.removeEventListener('orientationchange', update)
    if (vv) {
      vv.removeEventListener('resize', update)
      vv.removeEventListener('scroll', update)
    }
  }
}
