// 全局搜索与替换：搜索各类内容并跳转到对应位置；替换先预览、批量选择，执行前建立保护版本。
<script setup>
import { ref, computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { useSettings } from '@/stores/settings'
import { searchProject, planReplace, applyReplace, SEARCH_SCOPES } from '@/services/globalSearch'
import { session } from '@/services/session'
import { toast } from '@/services/toast'

const props = defineProps({
  project: { type: Object, required: true }
})
const emit = defineEmits(['change'])

const { t } = useI18n()
const router = useRouter()
const settings = useSettings()

const LIMIT = 300
const query = ref('')
const replacement = ref('')
const scopes = ref(SEARCH_SCOPES.slice())
const caseSensitive = ref(false)
const searched = ref(false)
const results = ref([])
const counts = ref({})
const plan = ref(null)
const selected = ref(new Set())
const running = ref(false)

const options = computed(() => ({ scopes: scopes.value, caseSensitive: caseSensitive.value, checkConfig: settings.checkConfig }))
const shown = computed(() => results.value.slice(0, LIMIT))

function runSearch() {
  const found = searchProject(props.project, query.value, options.value)
  results.value = found.results
  counts.value = found.counts
  searched.value = true
  plan.value = null
  selected.value = new Set()
}

function preview() {
  plan.value = planReplace(props.project, query.value, replacement.value, options.value)
  selected.value = new Set(plan.value.changes.map((change) => change.id))
}

function toggle(id) {
  const next = new Set(selected.value)
  if (next.has(id)) next.delete(id)
  else next.add(id)
  selected.value = next
}

function selectAll() {
  if (!plan.value) return
  selected.value = new Set(plan.value.changes.map((change) => change.id))
}

function clearAll() {
  selected.value = new Set()
}

async function apply() {
  if (!plan.value || running.value) return
  const changes = plan.value.changes.filter((change) => selected.value.has(change.id))
  if (changes.length === 0) return
  running.value = true
  try {
    // 执行前保护版本：可以在"历史版本"里恢复
    if (session.history && session.history.snapshot) {
      try {
        await session.history.snapshot(props.project, { type: 'safety', label: t('search.snapshotLabel', { query: query.value }) })
      } catch (e) {
        // 保护版本创建失败不阻断替换
      }
    }
    const result = applyReplace(props.project, changes, replacement.value)
    emit('change')
    toast.success(result.skipped > 0 ? t('search.appliedSkipped', { count: result.applied, skipped: result.skipped }) : t('search.applied', { count: result.applied }))
    runSearch()
  } finally {
    running.value = false
  }
}

function jump(result) {
  const base = '/story/' + props.project.ifid
  if (result.scope === 'world') {
    router.push({ path: base + '/world', query: { select: result.collection + ':' + result.entityId } })
    return
  }
  if (result.field === 'data') {
    router.push({ path: base + '/edit/' + result.pid, query: { sel: result.from + '-' + result.to } })
    return
  }
  router.push({ path: base + '/edit/' + result.pid })
}
</script>

<template>
  <div class="flex flex-col gap-2 h-full min-h-0">
    <div class="px-2 pt-2 flex flex-col gap-2 shrink-0">
      <input v-model="query" type="text" :placeholder="t('search.placeholder')" :aria-label="t('search.placeholder')" class="input input-bordered w-full min-h-[44px]" @keydown.enter="!$event.isComposing && runSearch()" />
      <div class="flex flex-wrap gap-2">
        <label v-for="scope in SEARCH_SCOPES" :key="scope" class="flex items-center gap-2 min-h-[40px] cursor-pointer">
          <input v-model="scopes" type="checkbox" class="checkbox checkbox-sm" :value="scope" />
          <span class="text-xs">{{ t('search.scope.' + scope) }}</span>
        </label>
      </div>
      <div class="flex flex-wrap gap-2 items-center">
        <label class="flex items-center gap-2 min-h-[40px] cursor-pointer">
          <input v-model="caseSensitive" type="checkbox" class="checkbox checkbox-sm" />
          <span class="text-xs">{{ t('search.caseSensitive') }}</span>
        </label>
        <button type="button" class="btn btn-sm min-h-[44px]" @click="runSearch">{{ t('search.run') }}</button>
      </div>
      <p v-if="searched" class="text-xs opacity-70">{{ t('search.summary', { count: results.length }) }}</p>
    </div>

    <div class="flex-1 min-h-0 overflow-auto px-2 pb-8 flex flex-col gap-2">
      <p v-if="!searched" class="p-2 text-sm opacity-70">{{ t('search.hint') }}</p>
      <p v-else-if="results.length === 0" class="p-2 text-sm opacity-70">{{ t('search.empty') }}</p>
      <ul v-else class="flex flex-col gap-1">
        <li v-for="result in shown" :key="result.id">
          <button type="button" class="w-full text-left py-2 px-2 rounded hover:bg-black/20 flex flex-col gap-0.5 min-h-[44px]" @click="jump(result)">
            <span class="text-xs font-medium flex flex-wrap items-center gap-2">
              <span class="badge badge-sm">{{ t('search.scope.' + result.scope) }}</span>
              <span class="truncate">{{ result.scope === 'world' ? result.entityName : result.name }}</span>
            </span>
            <span class="text-xs opacity-70 break-words">{{ result.snippet }}</span>
          </button>
        </li>
      </ul>
      <p v-if="results.length > shown.length" class="text-xs opacity-70">{{ t('search.more', { count: results.length - shown.length }) }}</p>

      <section class="border-t border-base-300 pt-2 flex flex-col gap-2">
        <h3 class="text-sm font-semibold">{{ t('search.replaceTitle') }}</h3>
        <p class="text-xs opacity-70">{{ t('search.replaceHint') }}</p>
        <input v-model="replacement" type="text" :placeholder="t('search.replacement')" :aria-label="t('search.replacement')" class="input input-bordered w-full min-h-[44px]" />
        <button type="button" class="btn btn-sm min-h-[44px] self-start" :disabled="query === ''" @click="preview">{{ t('search.preview') }}</button>
        <template v-if="plan">
          <p class="text-xs">{{ t('search.planSummary', { count: plan.total }) }}</p>
          <div class="flex flex-wrap gap-2">
            <button type="button" class="btn btn-sm min-h-[40px]" @click="selectAll">{{ t('search.selectAll') }}</button>
            <button type="button" class="btn btn-sm min-h-[40px]" @click="clearAll">{{ t('search.clearAll') }}</button>
          </div>
          <ul class="flex flex-col gap-1">
            <li v-for="change in plan.changes" :key="change.id">
              <label class="flex items-start gap-2 py-2 px-2 rounded hover:bg-black/20 cursor-pointer min-h-[44px]">
                <input type="checkbox" class="checkbox checkbox-sm mt-1" :checked="selected.has(change.id)" @change="toggle(change.id)" />
                <span class="flex flex-col gap-0.5 min-w-0">
                  <span class="text-xs font-medium flex flex-wrap items-center gap-2">
                    <span class="badge badge-sm">{{ t('search.scope.' + change.scope) }}</span>
                    <span class="truncate">{{ change.scope === 'world' ? change.entityName : change.name }}</span>
                  </span>
                  <span class="text-xs opacity-70 break-words">{{ change.before }} → {{ change.replacement }}</span>
                </span>
              </label>
            </li>
          </ul>
          <button type="button" class="btn btn-sm btn-primary min-h-[44px] self-start" :disabled="selected.size === 0 || running" @click="apply">{{ t('search.apply', { count: selected.size }) }}</button>
        </template>
      </section>
    </div>
  </div>
</template>