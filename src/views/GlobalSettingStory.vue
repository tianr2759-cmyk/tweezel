// 工程设置：标题、故事格式、起始段落、IFID、备份与 Twee 导出；CSS / JavaScript；历史版本。
<script setup>
import { ref, computed, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { storyData } from '@/stores/story'
import { useFormats } from '@/stores/formats'
import { STORY_FORMATS, CUSTOM_FORMAT } from '@/services/storyFormats'
import { serializeTwee } from '@/services/twee'
import { downloadStory } from '@/services/backup'
import { downloadText, buildFilename } from '@/services/download'
import { session } from '@/services/session'
import { toast } from '@/services/toast'
import AppNavbar from '@/components/AppNavbar.vue'
import CodeEditor from '@/components/CodeEditor.vue'
import HistoryPanel from '@/components/HistoryPanel.vue'

const { t } = useI18n()
const story = storyData()
const formats = useFormats()
const route = useRoute()

const mode = ref('setting')
const touch = () => session.touch && session.touch()
const formatInfo = ref(null)
const formatError = ref('')

const project = computed(() => story.story.find((item) => item.ifid === route.params.id) || null)
const startMissing = computed(() => !!project.value && !project.value.passage.some((p) => p.pid === project.value.startNode))

// 故事格式按需加载；格式或自定义地址变化时重新加载。
watch(
  () => (project.value ? project.value.storyformats + '|' + project.value.customFormatUrl : null),
  async () => {
    formatInfo.value = null
    formatError.value = ''
    if (!project.value || !project.value.storyformats) return
    try {
      formatInfo.value = await formats.load(project.value.storyformats, project.value.customFormatUrl)
    } catch (e) {
      formatError.value = String((e && e.message) || e)
    }
  },
  { immediate: true }
)

function backup() {
  if (!project.value) return
  downloadStory(project.value)
  toast.success(t('settings.backupDone'))
}

async function exportTwee() {
  if (!project.value) return
  try {
    const format = await formats.load(project.value.storyformats, project.value.customFormatUrl)
    const text = serializeTwee(project.value, { name: format.name, version: format.version })
    downloadText(buildFilename(project.value.title, 'twee'), text)
    toast.success(t('common.done'))
  } catch (e) {
    toast.error(t('global.exportFailed'))
  }
}
</script>

<template>
  <div class="flex flex-col h-full min-h-0">
    <AppNavbar :title="$t('global.title')" />

    <template v-if="project">
      <div class="p-2 shrink-0">
        <div class="tabs tabs-boxed">
          <button class="tab grow text-sm px-1 min-h-[44px]" :class="{ 'tab-active': mode === 'setting' }" @click="mode = 'setting'">{{ $t('global.tabSetting') }}</button>
          <button class="tab grow text-sm px-1 min-h-[44px]" :class="{ 'tab-active': mode === 'css' }" @click="mode = 'css'">{{ $t('global.tabCss') }}</button>
          <button class="tab grow text-sm px-1 min-h-[44px]" :class="{ 'tab-active': mode === 'js' }" @click="mode = 'js'">{{ $t('global.tabJs') }}</button>
          <button class="tab grow text-sm px-1 min-h-[44px]" :class="{ 'tab-active': mode === 'history' }" @click="mode = 'history'">{{ $t('global.tabHistory') }}</button>
        </div>
      </div>

      <div v-if="mode === 'setting'" class="flex-1 min-h-0 overflow-auto px-2 pb-6">
        <div class="form-control w-full">
          <label class="label"><span class="label-text">{{ $t('global.storyTitle') }}</span></label>
          <input v-model="project.title" type="text" :placeholder="$t('global.titlePlaceholder')" class="input input-bordered w-full min-h-[44px]" @input="touch" />
        </div>
        <div class="form-control w-full">
          <label class="label"><span class="label-text">{{ $t('global.formats') }}</span></label>
          <select v-model="project.storyformats" class="select select-bordered w-full min-h-[44px]" @change="touch">
            <option v-for="format in STORY_FORMATS" :key="format.val" :value="format.val">{{ format.name }}</option>
            <option :value="CUSTOM_FORMAT">Custom</option>
          </select>
        </div>
        <div class="p-2 text-sm">
          <template v-if="formatInfo">
            {{ $t('global.by') }} <span class="font-bold" v-html="formatInfo.author"></span>
            <div class="pt-1" v-html="formatInfo.description"></div>
          </template>
          <p v-if="formatError" class="alert alert-warning text-sm">{{ $t('global.formatLoadFailed', { detail: formatError }) }}</p>
          <div v-if="project.storyformats === CUSTOM_FORMAT">
            {{ $t('global.customUrl') }}
            <input v-model="project.customFormatUrl" type="text" :placeholder="$t('global.customPlaceholder')" class="input input-bordered w-full min-h-[44px] mt-1" @input="touch" />
          </div>
          <div v-if="!project.storyformats">{{ $t('global.chooseFormat') }}</div>
        </div>
        <div class="divider m-0"></div>
        <div class="form-control w-full">
          <label class="label"><span class="label-text">{{ $t('global.startAt') }}</span></label>
          <select v-model="project.startNode" class="select select-bordered w-full min-h-[44px]" @change="touch">
            <option v-for="passage in project.passage" :key="passage.pid" :value="passage.pid">{{ passage.name }}</option>
          </select>
          <p v-if="startMissing" class="alert alert-warning text-sm mt-2">{{ $t('global.startMissing') }}</p>
        </div>
        <div class="form-control w-full">
          <label class="label"><span class="label-text">{{ $t('global.ifid') }}</span></label>
          <input :value="project.ifid" disabled type="text" class="input input-disabled input-bordered w-full min-h-[44px]" />
        </div>
        <div class="divider"></div>
        <button class="btn btn-primary btn-block my-3 min-h-[44px]" @click="backup">{{ $t('global.backup') }}</button>
        <button class="btn btn-primary btn-block my-3 min-h-[44px]" @click="exportTwee">{{ $t('global.exportTwee') }}</button>
        <p class="text-sm py-2">{{ $t('global.exportNotes') }}</p>
        <ul class="list-disc ml-4 text-sm">
          <li>{{ $t('global.note1') }}</li>
          <li>{{ $t('global.note2') }}</li>
          <li>{{ $t('global.note3') }}</li>
        </ul>
      </div>

      <div v-else-if="mode === 'css'" class="flex-1 min-h-0 p-2">
        <CodeEditor v-model="project.userStyle" kind="css" :placeholder="$t('editor.codePlaceholder')" @update:model-value="touch" />
      </div>

      <div v-else-if="mode === 'js'" class="flex-1 min-h-0 p-2">
        <CodeEditor v-model="project.userScript" kind="js" :placeholder="$t('editor.codePlaceholder')" @update:model-value="touch" />
      </div>

      <div v-else class="flex-1 min-h-0 overflow-auto p-3">
        <HistoryPanel :ifid="project.ifid" />
      </div>
    </template>

    <div v-else class="flex-1 flex items-center justify-center p-4">
      <button class="btn min-h-[44px]" @click="$router.back()">{{ $t('common.back') }}</button>
    </div>
  </div>
</template>
