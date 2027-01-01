// 运行与导出：按需加载故事格式，编译成 HTML，在 iframe 中预览或下载。
<script setup>
import { ref, computed, onMounted } from 'vue'
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { storyData } from '@/stores/story'
import { useFormats } from '@/stores/formats'
import { buildGameHtml } from '@/services/gameBuilder'
import { downloadText, buildFilename } from '@/services/download'
import { toast } from '@/services/toast'
import AppNavbar from '@/components/AppNavbar.vue'

const { t } = useI18n()
const story = storyData()
const formats = useFormats()
const route = useRoute()

const state = ref('loading')
const errors = ref([])
const gameCode = ref('')
const isLoading = ref(true)

const project = computed(() => story.story.find((item) => item.ifid === route.params.id) || null)

async function build() {
  errors.value = []
  gameCode.value = ''
  isLoading.value = true
  state.value = 'loading'
  const current = project.value
  if (!current) {
    errors.value.push(t('play.noFormat'))
    state.value = 'error'
    isLoading.value = false
    return
  }
  if (current.passage.length === 0) errors.value.push(t('play.noPassage'))
  if (!current.storyformats) errors.value.push(t('play.noFormat'))
  if (errors.value.length > 0) {
    state.value = 'error'
    isLoading.value = false
    return
  }
  try {
    const format = await formats.load(current.storyformats, current.customFormatUrl)
    gameCode.value = buildGameHtml(current, format)
    state.value = 'ready'
    if (story.playState === 'export') exportHtml()
  } catch (e) {
    if (current.storyformats === 'custom' && !current.customFormatUrl) errors.value.push(t('play.customUrlMissing'))
    else errors.value.push(t('play.formatFailed', { detail: String((e && e.message) || e) }))
    state.value = 'error'
    isLoading.value = false
  }
}

onMounted(build)

function gameReady() {
  isLoading.value = false
}

function exportHtml() {
  if (!project.value || !gameCode.value) return
  downloadText(buildFilename(project.value.title, 'html'), gameCode.value, 'text/html;charset=utf-8')
  toast.success(t('common.done'))
}

const openCloseModal = () => {
  const element = document.getElementById('close-modal')
  if (element && !element.open) element.showModal()
}
</script>

<template>
  <div class="flex flex-col h-full min-h-0">
    <div v-if="state === 'error'" class="flex-1 min-h-0 overflow-auto p-3">
      <p class="font-semibold">{{ $t('play.errorsTitle') }}</p>
      <div v-for="(error, index) in errors" :key="index" class="py-1 break-words">{{ index + 1 }}. {{ error }}</div>
      <div class="flex gap-2 mt-3">
        <button class="btn btn-sm min-h-[44px]" @click="build">{{ $t('play.retry') }}</button>
        <button class="btn btn-sm btn-ghost min-h-[44px]" @click="$router.back()">{{ $t('common.back') }}</button>
      </div>
    </div>

    <div v-else-if="state === 'loading'" class="flex-1 flex items-center justify-center gap-2 p-4">
      <span class="loading loading-spinner loading-md"></span>
      <span>{{ $t('play.loadingFormat') }}</span>
    </div>

    <div v-else class="flex-1 min-h-0 flex flex-col">
      <div v-if="story.playState === 'play'" class="flex-1 min-h-0 flex flex-col bg-white relative">
        <button class="absolute bottom-2 left-2 z-10 btn btn-sm btn-square min-h-[44px] min-w-[44px] bg-black/30 border-0 text-white" :aria-label="$t('common.close')" @click="openCloseModal()">
          <svg fill="none" viewBox="0 0 24 24" stroke-width="1.5" stroke="currentColor" class="w-4 h-4">
            <path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
        <div v-if="isLoading" class="absolute inset-0 z-10 flex items-center justify-center gap-2 bg-base-100/80 text-base-content">
          <span class="loading loading-spinner loading-md"></span>
          <span>{{ $t('play.loading') }}</span>
        </div>
        <iframe id="storyWindow" class="flex-1 w-full border-0" :srcdoc="gameCode" @load="gameReady"></iframe>
      </div>

      <div v-else class="flex-1 min-h-0 flex flex-col">
        <AppNavbar :title="$t('play.title')" />
        <div class="p-4">
          <div role="alert" class="alert alert-success flex flex-col sm:flex-row gap-2">
            <span class="w-full">{{ $t('play.exportDone') }}</span>
            <button class="btn btn-info min-h-[44px]" @click="exportHtml">{{ $t('play.download') }}</button>
          </div>
        </div>
      </div>
    </div>

    <dialog id="close-modal" class="modal modal-bottom sm:modal-middle">
      <div class="modal-box">
        <form method="dialog">
          <button class="btn btn-circle btn-ghost absolute right-2 top-2 min-h-[44px] min-w-[44px]" :aria-label="$t('common.close')">✕</button>
        </form>
        <h3 class="font-bold text-lg mb-4 pr-8">{{ $t('play.quit') }}</h3>
        <div class="modal-action">
          <form method="dialog">
            <button class="btn btn-ghost min-h-[44px]">{{ $t('common.no') }}</button>
          </form>
          <button class="btn btn-success min-h-[44px]" @click="$router.back()">{{ $t('common.yes') }}</button>
        </div>
      </div>
    </dialog>
  </div>
</template>
