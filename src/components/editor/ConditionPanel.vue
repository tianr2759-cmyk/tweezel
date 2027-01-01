// 条件判断：插入或包裹 if、elseif、else、endif 四种宏。
<script setup>
import { BUILTIN_SNIPPETS, CONDITION_LIST } from '@/services/snippets'
import QuickPanel from './QuickPanel.vue'

const emit = defineEmits(['close', 'insert'])

const preview = { if: '<<if …>>', elseif: '<<elseif …>>', else: '<<else>>', endif: '<</if>>' }

const pick = (id) => {
  emit('insert', BUILTIN_SNIPPETS[id], 'snippet')
  emit('close')
}
</script>

<template>
  <QuickPanel :title="$t('panel.condition.title')" @close="emit('close')">
    <div class="grid grid-cols-2 gap-2">
      <button v-for="id in CONDITION_LIST" :key="id" type="button" class="btn btn-ghost min-h-[44px] h-auto py-2 flex-col gap-0" @click="pick(id)">
        <span class="text-sm">{{ $t('panel.condition.' + id) }}</span>
        <span class="text-xs opacity-60">{{ preview[id] }}</span>
      </button>
    </div>
  </QuickPanel>
</template>
