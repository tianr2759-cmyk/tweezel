// 快捷输入工具栏：紧凑、可横向滚动、可配置。按下时保持编辑器焦点与选区。
<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useSettings } from '@/stores/settings'
import { visibleToolbarItems } from '@/services/toolbar'

defineProps({
  active: { type: String, default: '' },
  snippet: { type: Object, default: () => ({ active: false, hasNext: false, hasPrev: false }) }
})
const emit = defineEmits(['action'])
const { t } = useI18n()
const settings = useSettings()

const items = computed(() => visibleToolbarItems(settings.toolbar))
const label = (item) => (item.kind === 'snippet' ? item.label : t('toolbar.' + item.id))

// 阻止按钮获得焦点，编辑器保持焦点与选区
const keepFocus = (event) => {
  event.preventDefault()
}
</script>

<template>
  <div class="flex gap-1 overflow-x-auto px-1.5 py-1 border-t border-base-300 bg-base-100 shrink-0" role="toolbar" :aria-label="$t('toolbar.title')">
    <button
      v-for="item in items"
      :key="item.id"
      type="button"
      class="btn btn-ghost btn-sm min-h-[44px] min-w-[44px] px-2.5 shrink-0 text-xs"
      :class="{ 'btn-active': active === item.id }"
      :aria-label="label(item)"
      :title="label(item)"
      @pointerdown="keepFocus"
      @click="emit('action', item)"
    >
      {{ label(item) }}
    </button>
    <template v-if="snippet.active">
      <button type="button" class="btn btn-ghost btn-sm min-h-[44px] min-w-[44px] px-2.5 shrink-0 text-xs" :aria-label="$t('toolbar.prev')" :disabled="!snippet.hasPrev" @pointerdown="keepFocus" @click="emit('action', { id: 'prevField', kind: 'command' })">
        {{ $t('toolbar.prev') }}
      </button>
      <button type="button" class="btn btn-ghost btn-sm min-h-[44px] min-w-[44px] px-2.5 shrink-0 text-xs" :aria-label="$t('toolbar.next')" :disabled="!snippet.hasNext" @pointerdown="keepFocus" @click="emit('action', { id: 'nextField', kind: 'command' })">
        {{ $t('toolbar.next') }}
      </button>
    </template>
  </div>
</template>
