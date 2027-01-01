// 应用外壳：启动时读取工程数据（必要时从旧版本迁移），完成后才渲染路由。
<script setup>
import { computed, onMounted } from 'vue'
import { useI18n } from 'vue-i18n'
import { storyData } from '@/stores/story'
import { useSettings } from '@/stores/settings'
import { projectStorage } from '@/services/storage/browser'
import { deleteDatabase } from '@/services/storage/idb'
import { createAutosave } from '@/services/autosave'
import { createHistory } from '@/services/history'
import { session, saveStatus } from '@/services/session'
import { downloadAllStories } from '@/services/backup'
import { downloadText } from '@/services/download'
import { appHeight } from '@/composables/viewport'
import { useInstallPrompt } from '@/composables/install'
import { confirm } from '@/composables/confirm'
import { toast } from '@/services/toast'
import ConfirmDialog from '@/components/ConfirmDialog.vue'

const { t } = useI18n()
const story = storyData()
const settings = useSettings()
const { prompt: installPrompt, promptInstall } = useInstallPrompt()

const saveErrorText = computed(() => ({
  quota: t('save.errorQuota'),
  corrupt: t('save.errorCorrupt'),
  unavailable: t('save.errorUnavailable')
}[saveStatus.error] || t('save.errorUnknown')))

async function bootstrap() {
  session.ready = false
  session.fatal = null
  session.detail = ''
  session.raw = null
  try {
    const result = await projectStorage.init()
    if (result.source === 'corrupt') {
      session.fatal = new Error('storage_corrupt')
      session.raw = result.raw
      return
    }
    story.story = result.story
    if (!settings.initialized) settings.applyLegacy(result.source === 'legacy' ? result.legacySettings : null)
    settings.ensureDefaults()
    session.storage = projectStorage
    const history = createHistory(projectStorage)
    session.history = history
    const autosave = createAutosave(story, projectStorage, {
      status: saveStatus,
      initialJson: JSON.stringify({ story: result.story }),
      onSaved: () => {
        for (const item of story.story) history.maybeAutoSnapshot(item)
      }
    })
    session.flush = autosave.flush
    session.touch = autosave.touch
    session.ready = true
  } catch (e) {
    session.fatal = e
    session.detail = String((e && e.message) || e)
  }
}

onMounted(bootstrap)

function downloadRaw() {
  if (!session.raw) return
  downloadText('tweezel-raw-storage.txt', session.raw)
}

async function resetStorage() {
  const ok = await confirm({
    title: t('app.resetStorage'),
    message: t('app.resetConfirm'),
    confirmText: t('app.resetStorage'),
    cancelText: t('common.cancel'),
    danger: true
  })
  if (!ok) return
  try {
    await deleteDatabase()
    toast.success(t('app.resetDone'))
    window.location.reload()
  } catch (e) {
    session.detail = String((e && e.message) || e)
  }
}

function neverInstall() {
  installPrompt.value = null
  settings.askInstall = false
}
</script>

<template>
  <div class="font-sans relative flex flex-col overflow-hidden" :style="{ height: appHeight + 'px' }" :data-theme="settings.theme">
    <div v-if="session.fatal" class="flex-1 min-h-0 overflow-auto p-4 flex flex-col gap-3 items-start">
      <h1 class="text-lg font-bold">{{ $t('app.loadFailed') }}</h1>
      <p v-if="session.detail" class="text-sm break-words">{{ $t('app.loadFailedDetail', { detail: session.detail }) }}</p>
      <div class="flex flex-wrap gap-2">
        <button class="btn min-h-[44px]" @click="bootstrap">{{ $t('app.retry') }}</button>
        <button v-if="session.raw" class="btn min-h-[44px]" @click="downloadRaw">{{ $t('app.downloadRaw') }}</button>
        <button v-if="session.raw" class="btn btn-error min-h-[44px]" @click="resetStorage">{{ $t('app.resetStorage') }}</button>
      </div>
    </div>

    <div v-else-if="!session.ready" class="flex-1 flex items-center justify-center gap-2 p-4">
      <span class="loading loading-spinner loading-md"></span>
      <span>{{ $t('app.loadingStorage') }}</span>
    </div>

    <template v-else>
      <div v-if="saveStatus.state === 'error'" role="alert" class="alert alert-error rounded-none py-2 text-sm shrink-0 flex flex-col sm:flex-row gap-2">
        <span class="flex-1">{{ saveErrorText }}</span>
        <div class="flex gap-2">
          <button class="btn btn-sm min-h-[40px]" @click="session.flush && session.flush()">{{ $t('save.retry') }}</button>
          <button class="btn btn-sm min-h-[40px]" @click="downloadAllStories(story.story)">{{ $t('save.exportBackup') }}</button>
        </div>
      </div>
      <RouterView class="flex-1 min-h-0" />
    </template>

    <div v-if="installPrompt && settings.askInstall && session.ready" class="absolute bottom-0 w-full flex justify-center items-center p-2 z-50">
      <div role="alert" class="alert alert-success shadow-lg flex flex-col sm:flex-row gap-2">
        <span>{{ $t('app.installTitle') }}</span>
        <div class="flex-none flex gap-1">
          <button class="btn btn-sm min-h-[40px]" @click="neverInstall()">{{ $t('app.installNever') }}</button>
          <button class="btn btn-sm min-h-[40px]" @click="installPrompt = null">{{ $t('app.installDeny') }}</button>
          <button class="btn btn-sm btn-primary min-h-[40px]" @click="promptInstall()">{{ $t('app.install') }}</button>
        </div>
      </div>
    </div>

    <ConfirmDialog />
  </div>
</template>

<style>
body {
  line-height: 1.6;
  font-family: Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen, Ubuntu, Cantarell, 'Fira Sans', 'Droid Sans', 'Helvetica Neue', sans-serif;
  font-size: 14px;
  text-rendering: optimizeLegibility;
  -webkit-font-smoothing: antialiased;
  -moz-osx-font-smoothing: grayscale;
}
</style>
