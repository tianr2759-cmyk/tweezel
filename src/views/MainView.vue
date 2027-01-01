// 工程列表：新建、搜索、排序、删除，以及全局设置（界面 / 编辑器 / 数据 / 导入导出）。
<script setup>
import { ref, computed, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import draggable from 'vuedraggable'
import { storyData } from '@/stores/story'
import { useSettings } from '@/stores/settings'
import { createStory } from '@/services/storyModel'
import { parseBackup, parseTweeFile, mergeStories } from '@/services/importExport'
import { downloadAllStories } from '@/services/backup'
import { describeValidationErrors, describeWarnings } from '@/services/messages'
import { compact, formatBytes } from '@/services/text'
import { storageEstimate } from '@/services/storage/browser'
import { setLocale } from '@/i18n'
import { confirm } from '@/composables/confirm'
import { useInstallPrompt } from '@/composables/install'
import { session, saveStatus } from '@/services/session'
import { toast } from '@/services/toast'
import AppNavbar from '@/components/AppNavbar.vue'
import SaveStatus from '@/components/SaveStatus.vue'
import EditorSettings from '@/components/EditorSettings.vue'

const { t, locale } = useI18n()
const story = storyData()
const settings = useSettings()
const { prompt: installPrompt, promptInstall } = useInstallPrompt()
const touch = () => session.touch && session.touch()

const storyName = ref('')
const search = ref('')
const settingTab = ref('interface')
const estimate = ref(null)
const loadStoryTwee = ref(null)
const loadStory = ref(null)
const loadWholeStory = ref(null)

const THEME_LIST = ['garden', 'business', 'wireframe', 'black', 'valentine', 'retro', 'fantasy', 'pastel', 'autumn', 'winter']
const SETTING_TABS = [
  { id: 'interface', label: 'settings.tabInterface' },
  { id: 'editor', label: 'settings.tabEditor' },
  { id: 'data', label: 'settings.tabData' },
  { id: 'import', label: 'settings.tabImport' }
]

const filteredStory = computed(() => {
  if (search.value === '') return story.story
  const query = compact(search.value)
  return story.story.filter((item) => compact(item.title).includes(query))
})

watch(() => settings.locale, (value) => setLocale(value))

const storageInfo = computed(() => (session.storage ? session.storage.info : null))
const storageLabel = computed(() => (storageInfo.value && storageInfo.value.backend === 'idb' ? t('settings.storageIdb') : t('settings.storageLs')))
const lastSavedText = computed(() => (saveStatus.lastSavedAt ? t('save.lastSaved', { time: new Date(saveStatus.lastSavedAt).toLocaleTimeString(locale.value) }) : t('save.neverSaved')))
const usageText = computed(() => (estimate.value ? t('settings.usage', { used: formatBytes(estimate.value.usage), quota: formatBytes(estimate.value.quota) }) : t('settings.usageUnknown')))

const openModal = (id) => {
  const element = document.getElementById(id)
  if (element && !element.open) element.showModal()
}
const closeModal = (id) => {
  const element = document.getElementById(id)
  if (element && element.open) element.close()
}

function create() {
  const title = storyName.value.trim()
  if (title.length < 1) {
    toast.error(t('home.nameRequired'))
    return
  }
  story.story.push(createStory(title, { start: t('starter.start'), about: t('starter.about') }))
  touch()
  storyName.value = ''
  closeModal('create-modal')
}

async function deleteStory(ifid) {
  const target = story.story.find((item) => item.ifid === ifid)
  if (!target) return
  const ok = await confirm({
    title: t('common.delete'),
    message: t('home.deleteConfirm', { title: target.title }),
    confirmText: t('common.delete'),
    cancelText: t('common.cancel'),
    danger: true
  })
  if (!ok) return
  story.story = story.story.filter((item) => item.ifid !== ifid)
  touch()
  toast.success(t('home.deleted'))
}

async function selectTab(id) {
  settingTab.value = id
  if (id === 'data') estimate.value = await storageEstimate()
}

async function saveNow() {
  if (session.flush) await session.flush()
}

function backupAll() {
  downloadAllStories(story.story)
  toast.success(t('settings.backupDone'))
}

function readFile(input, handler) {
  const file = input && input.files && input.files[0]
  if (!file) return
  const reader = new FileReader()
  reader.onload = (event) => handler(String(event.target.result))
  reader.onerror = () => toast.error(t('settings.importReadFailed'))
  reader.readAsText(file)
  input.value = ''
}

const importTwee = () => readFile(loadStoryTwee.value, (text) => applyImport(parseTweeFile(text)))
const importBackup = () => readFile(loadStory.value, (text) => applyImport(parseBackup(text)))
const importAll = () => readFile(loadWholeStory.value, (text) => applyImport(parseBackup(text)))

function reportImportError(error) {
  if (error.code === 'not_json') toast.error(t('settings.importNotJson'))
  else if (error.code === 'empty') toast.error(t('settings.importEmpty'))
  else if (error.code === 'no_passages') toast.error(t('settings.importTweeEmpty'))
  else toast.error(t('settings.importInvalidDetail', { reason: describeValidationErrors(error.errors) }))
}

// 先完整校验，再一次性替换整个列表；任何一步失败都不会破坏已有工程。
async function applyImport(result) {
  if (!result.ok) {
    reportImportError(result.error)
    return
  }
  const { stories: merged, replaced } = mergeStories(story.story, result.stories)
  if (replaced.length > 0) {
    const ok = await confirm({
      title: t('settings.loadBackup'),
      message: t('settings.replaceConfirm', { count: replaced.length }),
      confirmText: t('common.confirm'),
      cancelText: t('common.cancel')
    })
    if (!ok) return
    for (const ifid of replaced) {
      const current = story.story.find((item) => item.ifid === ifid)
      try {
        await session.history.snapshot(current, { type: 'safety', label: t('history.typeSafety') })
      } catch (e) {
        // 保护版本创建失败不阻断导入
      }
    }
  }
  story.story = merged
  touch()
  if (session.flush) await session.flush()
  toast.success(t('settings.importDone', { count: result.stories.length }))
  if (replaced.length > 0) toast.info(t('settings.importReplaced', { count: replaced.length }))
  if (result.warnings && result.warnings.length > 0) {
    toast.warning(t('settings.importWarnings', { details: describeWarnings(result.warnings, result.stories) }))
  }
}
</script>

<template>
  <div class="relative flex flex-col h-full min-h-0">
    <AppNavbar :back="false" :title="$t('app.name')">
      <template #actions>
        <div class="dropdown dropdown-bottom dropdown-end">
          <div tabindex="0" role="button" class="btn btn-ghost btn-square" :aria-label="$t('common.more')">
            <svg fill="none" viewBox="0 0 24 24" class="inline-block w-5 h-5 stroke-current"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 12h.01M12 12h.01M19 12h.01M6 12a1 1 0 11-2 0 1 1 0 012 0zm7 0a1 1 0 11-2 0 1 1 0 012 0zm7 0a1 1 0 11-2 0 1 1 0 012 0z"></path></svg>
          </div>
          <ul class="dropdown-content z-[1] menu p-2 rounded-box shadow-xl bg-base-100 text-base-content mt-2 w-40">
            <li><button class="min-h-[44px]" @click="openModal('setting-modal')">{{ $t('home.setting') }}</button></li>
            <li><button class="min-h-[44px]" @click="openModal('about-modal')">{{ $t('home.about') }}</button></li>
            <li v-if="installPrompt"><button class="min-h-[44px]" @click="promptInstall()">{{ $t('home.install') }}</button></li>
          </ul>
        </div>
      </template>
    </AppNavbar>

    <div class="p-2 shrink-0">
      <label class="join w-full">
        <input v-model="search" type="text" :placeholder="$t('common.search')" :aria-label="$t('common.search')" class="input input-bordered join-item grow min-h-[44px]" />
        <span class="cursor-pointer join-item btn min-h-[44px] px-3" @click="search = ''">
          <svg v-if="search.length > 0" class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke-width="1.5" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12" /></svg>
          <svg v-else class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke-width="1.5" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" /></svg>
        </span>
      </label>
    </div>

    <div class="flex-1 min-h-0 overflow-auto px-2 pb-24">
      <template v-if="filteredStory.length > 0">
        <draggable :list="filteredStory" handle=".handle" item-key="ifid" @change="touch">
          <template #item="{ element }">
            <div class="relative flex items-center hover:bg-black/20">
              <div v-if="search.length == 0" class="handle absolute left-1 cursor-move p-2">
                <svg class="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                  <path fill-rule="evenodd" d="M3 5a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zM3 10a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zM3 15a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1z" clip-rule="evenodd" />
                </svg>
              </div>
              <div class="absolute right-0">
                <div class="dropdown dropdown-bottom dropdown-end">
                  <div tabindex="0" role="button" class="btn btn-ghost btn-square min-h-[44px] min-w-[44px]" :aria-label="$t('common.more')">
                    <svg fill="none" viewBox="0 0 24 24" class="inline-block w-5 h-5 stroke-current"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 12h.01M12 12h.01M19 12h.01M6 12a1 1 0 11-2 0 1 1 0 012 0zm7 0a1 1 0 11-2 0 1 1 0 012 0zm7 0a1 1 0 11-2 0 1 1 0 012 0z"></path></svg>
                  </div>
                  <ul class="dropdown-content z-[1] menu p-2 bg-base-100 text-base-content rounded-box shadow-xl">
                    <li>
                      <button class="bg-error text-error-content min-h-[44px]" @click="deleteStory(element.ifid)">{{ $t('common.delete') }}</button>
                    </li>
                  </ul>
                </div>
              </div>
              <router-link :to="`/story/${element.ifid}`" class="py-4 w-full px-14 truncate min-h-[48px]">
                {{ element.title }}
              </router-link>
            </div>
          </template>
        </draggable>
      </template>
    </div>

    <button class="tw-fab btn btn-primary btn-circle min-h-[56px] min-w-[56px] shadow-lg" :aria-label="$t('home.startCreating')" @click="openModal('create-modal')">
      <svg fill="none" viewBox="0 0 24 24" stroke-width="1.5" stroke="currentColor" class="w-6 h-6">
        <path stroke-linecap="round" stroke-linejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
      </svg>
    </button>

    <dialog id="create-modal" class="modal modal-bottom sm:modal-middle">
      <div class="modal-box">
        <form method="dialog">
          <button class="btn btn-circle btn-ghost absolute right-2 top-2 min-h-[44px] min-w-[44px]" :aria-label="$t('common.close')">✕</button>
        </form>
        <h3 class="font-bold text-lg mb-4 pr-8">{{ $t('home.newStory') }}</h3>
        <input v-model="storyName" type="text" :placeholder="$t('home.storyTitle')" class="input input-bordered w-full min-h-[44px]" @keydown.enter="!$event.isComposing && create()" />
        <div class="modal-action">
          <button class="btn btn-success min-h-[44px]" @click="create()">{{ $t('home.startCreating') }}</button>
        </div>
      </div>
    </dialog>

    <dialog id="setting-modal" class="modal modal-bottom sm:modal-middle">
      <div class="modal-box p-4 max-w-xl">
        <form method="dialog">
          <button class="btn btn-circle btn-ghost absolute right-2 top-2 min-h-[44px] min-w-[44px]" :aria-label="$t('common.close')">✕</button>
        </form>
        <h3 class="font-bold text-lg mb-3 pr-8">{{ $t('settings.title') }}</h3>
        <div class="tabs tabs-boxed mb-3">
          <button v-for="tab in SETTING_TABS" :key="tab.id" class="tab grow text-sm px-1 min-h-[44px]" :class="{ 'tab-active': settingTab === tab.id }" @click="selectTab(tab.id)">
            {{ $t(tab.label) }}
          </button>
        </div>

        <div v-if="settingTab === 'interface'" class="flex flex-col gap-2">
          <label class="form-control">
            <span class="label-text py-1">{{ $t('settings.language') }}</span>
            <select v-model="settings.locale" class="select select-bordered w-full min-h-[44px]">
              <option value="auto">{{ $t('settings.langAuto') }}</option>
              <option value="zh-CN">{{ $t('settings.langZh') }}</option>
              <option value="en">{{ $t('settings.langEn') }}</option>
            </select>
          </label>
          <p class="pt-2">{{ $t('settings.theme') }}</p>
          <div class="grid grid-cols-2 gap-1">
            <label v-for="theme in THEME_LIST" :key="theme" class="label cursor-pointer bg-base-100 rounded-md p-2 min-h-[44px]" :data-theme="theme">
              <div class="flex flex-row gap-1 items-center">
                <span class="aspect-square w-5 text-center bg-primary text-primary-content">A</span>
                <span class="aspect-square w-5 text-center bg-secondary text-secondary-content">A</span>
                <span class="aspect-square w-5 text-center bg-accent text-accent-content">A</span>
                <span class="label-text capitalize truncate">{{ theme }}</span>
              </div>
              <input v-model="settings.theme" type="radio" name="theme-radio" class="radio radio-sm" :value="theme" />
            </label>
          </div>
        </div>

        <div v-else-if="settingTab === 'editor'" class="flex flex-col gap-2">
          <EditorSettings />
          <div class="divider m-0"></div>
          <label class="label cursor-pointer min-h-[44px]">
            <span class="label-text">{{ $t('settings.detect') }}</span>
            <input v-model="settings.detectErrPassage" type="checkbox" class="toggle" />
          </label>
        </div>

        <div v-else-if="settingTab === 'data'" class="flex flex-col gap-3">
          <div class="flex items-center justify-between gap-2 min-h-[44px]">
            <SaveStatus />
            <button class="btn btn-sm min-h-[40px]" @click="saveNow">{{ $t('save.saveNow') }}</button>
          </div>
          <p class="text-sm opacity-70">{{ lastSavedText }}</p>
          <div class="divider m-0"></div>
          <p class="font-medium">{{ $t('settings.storage') }}</p>
          <p class="text-sm">{{ storageLabel }}</p>
          <p class="text-sm opacity-70">{{ usageText }}</p>
          <p v-if="storageInfo && storageInfo.migrated" class="alert alert-info text-sm">{{ $t('settings.migrated') }}</p>
          <p v-else-if="storageInfo && storageInfo.legacyPresent && storageInfo.legacyError" class="alert alert-warning text-sm">{{ $t('settings.legacyError') }}</p>
          <p v-else-if="storageInfo && storageInfo.legacyPresent" class="text-sm opacity-70">{{ $t('settings.legacyKept') }}</p>
          <p v-if="storageInfo && storageInfo.skippedStories > 0" class="alert alert-warning text-sm">{{ $t('settings.legacySkipped', { count: storageInfo.skippedStories }) }}</p>
          <p v-if="storageInfo && storageInfo.droppedPassages > 0" class="alert alert-warning text-sm">{{ $t('settings.legacyDropped', { count: storageInfo.droppedPassages }) }}</p>
          <div class="divider m-0"></div>
          <p class="font-medium">{{ $t('settings.backupAll') }}</p>
          <p class="text-sm opacity-70">{{ $t('settings.backupAllHint') }}</p>
          <button class="btn btn-primary min-h-[44px]" @click="backupAll">{{ $t('settings.backupAllBtn') }}</button>
        </div>

        <div v-else class="flex flex-col gap-3">
          <div>
            <p class="font-medium">{{ $t('settings.loadTwee') }}</p>
            <p class="text-sm opacity-70 py-1">{{ $t('settings.tweeHint') }}</p>
            <p class="text-sm opacity-70 pb-2">{{ $t('settings.tweeFormatHint') }}</p>
            <button class="btn btn-primary btn-block min-h-[44px]" @click="loadStoryTwee.click()">{{ $t('settings.chooseFile') }}</button>
            <input ref="loadStoryTwee" class="h-0 w-0" type="file" accept=".twee,.tw" @change="importTwee" />
          </div>
          <div class="divider m-0"></div>
          <div>
            <p class="font-medium">{{ $t('settings.loadBackup') }}</p>
            <p class="text-sm opacity-70 py-1">{{ $t('settings.backupHint') }}</p>
            <button class="btn btn-primary btn-block min-h-[44px]" @click="loadStory.click()">{{ $t('settings.chooseFile') }}</button>
            <input ref="loadStory" class="h-0 w-0" type="file" accept=".tweezeldata,.json" @change="importBackup" />
          </div>
          <div class="divider m-0"></div>
          <div>
            <p class="font-medium">{{ $t('settings.loadAll') }}</p>
            <p class="text-sm opacity-70 py-1">{{ $t('settings.backupHint') }}</p>
            <button class="btn btn-primary btn-block min-h-[44px]" @click="loadWholeStory.click()">{{ $t('settings.loadAllBtn') }}</button>
            <input ref="loadWholeStory" class="h-0 w-0" type="file" accept=".tweezeldata,.json" @change="importAll" />
          </div>
        </div>
      </div>
    </dialog>

    <dialog id="about-modal" class="modal modal-bottom sm:modal-middle">
      <div class="modal-box">
        <form method="dialog">
          <button class="btn btn-circle btn-ghost absolute right-2 top-2 min-h-[44px] min-w-[44px]" :aria-label="$t('common.close')">✕</button>
        </form>
        <p class="p-1 mt-2">{{ $t('about.p1') }}</p>
        <p class="p-1 mt-2">{{ $t('about.p2') }}</p>
        <p class="p-1 mt-2">{{ $t('about.p3') }}</p>
        <p class="p-1 mt-2 whitespace-pre-line" v-html="$t('about.p4')"></p>
        <p class="p-1 mt-2 whitespace-pre-line" v-html="$t('about.p5')"></p>
        <form method="dialog">
          <button class="btn btn-success btn-block min-h-[44px] mt-2">{{ $t('about.happy') }}</button>
        </form>
      </div>
    </dialog>
  </div>
</template>
