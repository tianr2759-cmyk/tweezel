// PWA 安装提示的捕获与触发。

import { ref } from 'vue'

const prompt = ref(null)
let started = false

export function useInstallPrompt() {
  if (!started && typeof window !== 'undefined') {
    started = true
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault()
      prompt.value = e
    })
    window.addEventListener('appinstalled', () => {
      prompt.value = null
    })
  }
  const promptInstall = () => {
    if (!prompt.value) return
    prompt.value.prompt()
    prompt.value = null
  }
  return { prompt, promptInstall }
}
