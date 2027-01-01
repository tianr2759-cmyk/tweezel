import { createApp } from 'vue'
import { createPinia } from 'pinia'
import piniaPluginPersistedstate from 'pinia-plugin-persistedstate'
import App from './App.vue'
import './registerServiceWorker'
import router from './router'
import { i18n, setLocale } from './i18n'
import { useSettings } from './stores/settings'
import { startViewportTracking } from './composables/viewport'
import './index.css'

const app = createApp(App)
const pinia = createPinia()
pinia.use(piniaPluginPersistedstate)

app.use(pinia)
app.use(router)
app.use(i18n)

// 设置仓库在此时创建并从 localStorage 同步恢复，然后才能决定界面语言。
setLocale(useSettings().locale)
startViewportTracking()

app.mount('#app')
