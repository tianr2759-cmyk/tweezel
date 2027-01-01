// 剧情链接：搜索段落，点一下插入 [[段落]] 或 [[显示文本|段落]]。
<script setup>
import { ref, computed } from 'vue'
import { compact } from '@/services/text'
import QuickPanel from './QuickPanel.vue'

const props = defineProps({
  passages: { type: Array, default: () => [] }
})
const emit = defineEmits(['close', 'insert'])

const LIMIT = 200
const search = ref('')
const withText = ref(false)

const filtered = computed(() => {
  const query = compact(search.value)
  return query ? props.passages.filter((passage) => compact(passage.name).includes(query)) : props.passages
})
const shown = computed(() => filtered.value.slice(0, LIMIT))

const pick = (name) => {
  emit('insert', withText.value ? '[[#{1:显示文本}|' + name + ']]' : '[[' + name + ']]', withText.value ? 'snippet' : 'text')
  emit('close')
}
</script>

<template>
  <QuickPanel :title="$t('panel.link.title')" @close="emit('close')">
    <div class="flex flex-col gap-2">
      <input v-model="search" type="text" :placeholder="$t('panel.link.search')" :aria-label="$t('panel.link.search')" class="input input-bordered input-sm w-full min-h-[44px]" />
      <label class="label cursor-pointer justify-start gap-2 min-h-[44px]">
        <input v-model="withText" type="checkbox" class="checkbox checkbox-sm" />
        <span class="label-text">{{ $t('panel.link.withText') }}</span>
      </label>
      <p v-if="filtered.length === 0" class="text-sm opacity-70">{{ $t('panel.link.empty') }}</p>
      <div v-else class="flex flex-col">
        <button v-for="passage in shown" :key="passage.pid" type="button" class="btn btn-ghost btn-sm justify-start min-h-[44px] font-normal" @click="pick(passage.name)">
          {{ passage.name }}
        </button>
      </div>
      <p v-if="filtered.length > shown.length" class="text-xs opacity-70">{{ $t('panel.link.more', { count: filtered.length - shown.length }) }}</p>
    </div>
  </QuickPanel>
</template>
