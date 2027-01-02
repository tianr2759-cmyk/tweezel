// 全局变量与宏分析：变量的初始化、修改与读取位置，疑似未初始化变量、重复检定编号与无法识别的宏。
// 只读分析；结论来自静态字符串匹配，界面上必须说明局限。
<script setup>
import { ref, computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { useSettings } from '@/stores/settings'
import { analyzeVariables } from '@/services/variableAnalysis'
import { compact } from '@/services/text'

const props = defineProps({
  project: { type: Object, required: true }
})

const { t } = useI18n()
const router = useRouter()
const settings = useSettings()

const search = ref('')
const expanded = ref('')

const analysis = computed(() => analyzeVariables(props.project, { checkConfig: settings.checkConfig }))
const variables = computed(() => {
  const query = compact(search.value)
  if (!query) return analysis.value.variables
  return analysis.value.variables.filter((item) => compact(item.name).includes(query))
})

const jump = (location) => {
  if (!location || location.script || !location.pid) return
  router.push({ path: '/story/' + props.project.ifid + '/edit/' + location.pid, query: { sel: location.from + '-' + location.to } })
}
</script>

<template>
  <div class="flex flex-col gap-2 h-full min-h-0">
    <div class="px-2 pt-2 flex flex-col gap-2 shrink-0">
      <p class="text-xs opacity-70">{{ t('analysis.hint') }}</p>
      <p class="text-xs">{{ t('analysis.summary', { variables: analysis.counts.variables, uninitialized: analysis.counts.uninitialized, duplicates: analysis.counts.duplicateIds, unknown: analysis.counts.unknownMacros }) }}</p>
      <input v-model="search" type="text" :placeholder="t('analysis.search')" :aria-label="t('analysis.search')" class="input input-bordered w-full min-h-[44px]" />
    </div>

    <div class="flex-1 min-h-0 overflow-auto px-2 pb-8 flex flex-col gap-3">
      <section v-if="analysis.uninitialized.length > 0" class="flex flex-col gap-1">
        <h3 class="text-sm font-semibold text-warning">{{ t('analysis.uninitialized') }}</h3>
        <p class="text-xs opacity-70">{{ t('analysis.uninitializedHint') }}</p>
        <ul class="flex flex-wrap gap-1">
          <li v-for="name in analysis.uninitialized" :key="name" class="badge badge-warning">{{ name }}</li>
        </ul>
      </section>

      <section v-if="analysis.duplicateIds.length > 0" class="flex flex-col gap-1">
        <h3 class="text-sm font-semibold text-error">{{ t('analysis.duplicates') }}</h3>
        <div v-for="item in analysis.duplicateIds" :key="item.id">
          <div class="text-sm font-medium">{{ item.id }}</div>
          <div class="flex flex-wrap gap-1">
            <button v-for="(location, index) in item.locations" :key="index" type="button" class="btn btn-ghost btn-xs min-h-[36px]" @click="jump(location)">
              {{ location.name }} · {{ location.line }}
            </button>
          </div>
        </div>
      </section>

      <section v-if="analysis.unknownMacros.length > 0" class="flex flex-col gap-1">
        <h3 class="text-sm font-semibold text-warning">{{ t('analysis.unknownMacros') }}</h3>
        <p class="text-xs opacity-70">{{ t('analysis.unknownHint') }}</p>
        <div v-for="item in analysis.unknownMacros" :key="item.name">
          <div class="text-sm font-medium">&lt;&lt;{{ item.name }}&gt;&gt;</div>
          <div class="flex flex-wrap gap-1">
            <button v-for="(location, index) in item.locations" :key="index" type="button" class="btn btn-ghost btn-xs min-h-[36px]" :disabled="!!location.script" @click="jump(location)">
              {{ location.passage }} · {{ location.line }}
            </button>
          </div>
        </div>
      </section>

      <section class="flex flex-col gap-1">
        <h3 class="text-sm font-semibold">{{ t('analysis.variables') }}</h3>
        <p v-if="variables.length === 0" class="text-xs opacity-70">{{ t('analysis.noVariables') }}</p>
        <div v-for="item in variables" :key="item.name" class="border border-base-300 rounded p-2">
          <button type="button" class="w-full text-left flex flex-wrap items-center gap-2 min-h-[44px]" @click="expanded = expanded === item.name ? '' : item.name">
            <span class="font-medium text-sm">{{ item.name }}</span>
            <span class="badge badge-sm">{{ item.kind === 'story' ? t('analysis.story') : t('analysis.temp') }}</span>
            <span v-if="item.uninitialized" class="badge badge-sm badge-warning">{{ t('analysis.uninitializedBadge') }}</span>
            <span class="text-xs opacity-70 ml-auto">{{ t('analysis.counts', { init: item.initialized.length, write: item.writes.length, read: item.reads.length }) }}</span>
          </button>
          <div v-if="expanded === item.name" class="flex flex-col gap-2 pt-2">
            <p v-if="item.properties.length > 0" class="text-xs opacity-70 break-words">{{ t('analysis.properties') }}: {{ item.properties.join(' ') }}</p>
            <div>
              <h4 class="text-xs font-semibold">{{ t('analysis.initialized') }}</h4>
              <p v-if="item.initialized.length === 0" class="text-xs opacity-70">{{ t('analysis.none') }}</p>
              <div v-else class="flex flex-wrap gap-1">
                <button v-for="(location, index) in item.initialized" :key="index" type="button" class="btn btn-ghost btn-xs min-h-[36px]" :disabled="!!location.script" @click="jump(location)">
                  {{ location.name }} · {{ location.line }}
                </button>
              </div>
            </div>
            <div>
              <h4 class="text-xs font-semibold">{{ t('analysis.writes') }}</h4>
              <p v-if="item.writes.length === 0" class="text-xs opacity-70">{{ t('analysis.none') }}</p>
              <div v-else class="flex flex-wrap gap-1">
                <button v-for="(location, index) in item.writes" :key="index" type="button" class="btn btn-ghost btn-xs min-h-[36px]" @click="jump(location)">
                  {{ location.name }} · {{ location.line }}
                </button>
              </div>
            </div>
            <div>
              <h4 class="text-xs font-semibold">{{ t('analysis.reads') }}</h4>
              <p v-if="item.reads.length === 0" class="text-xs opacity-70">{{ t('analysis.none') }}</p>
              <div v-else class="flex flex-wrap gap-1">
                <button v-for="(location, index) in item.reads" :key="index" type="button" class="btn btn-ghost btn-xs min-h-[36px]" @click="jump(location)">
                  {{ location.name }} · {{ location.line }}
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section v-if="analysis.customMacros.length > 0" class="flex flex-col gap-1">
        <h3 class="text-sm font-semibold">{{ t('analysis.customMacros') }}</h3>
        <ul class="flex flex-wrap gap-1">
          <li v-for="name in analysis.customMacros" :key="name" class="badge badge-outline">&lt;&lt;{{ name }}&gt;&gt;</li>
        </ul>
      </section>

      <section v-if="analysis.declarations.length > 0" class="flex flex-col gap-1">
        <h3 class="text-sm font-semibold">{{ t('analysis.declarations') }}</h3>
        <ul class="flex flex-wrap gap-1">
          <li v-for="item in analysis.declarations" :key="item.name + ':' + item.line" class="badge badge-ghost">{{ item.name }} · {{ item.line }}</li>
        </ul>
      </section>

      <p class="text-xs opacity-70">{{ t('analysis.limits') }}</p>
    </div>
  </div>
</template>