// 常用 SugarCube 宏：点一下插入带占位符的宏。
<script setup>
import { BUILTIN_SNIPPETS, MACRO_LIST } from '@/services/snippets'
import QuickPanel from './QuickPanel.vue'

const emit = defineEmits(['close', 'insert'])

const tag = (id) => '<<' + id + '>>'

const pick = (id) => {
  emit('insert', BUILTIN_SNIPPETS[id], 'snippet')
  emit('close')
}
</script>

<template>
  <QuickPanel :title="$t('panel.macro.title')" @close="emit('close')">
    <div class="grid grid-cols-2 gap-1">
      <button v-for="macro in MACRO_LIST" :key="macro.id" type="button" class="btn btn-ghost btn-sm min-h-[44px] h-auto py-1 flex-col gap-0 items-start" @click="pick(macro.id)">
        <span class="text-sm font-mono">{{ tag(macro.id) }}</span>
        <span class="text-xs opacity-60">{{ $t(macro.desc) }}</span>
      </button>
    </div>
  </QuickPanel>
</template>