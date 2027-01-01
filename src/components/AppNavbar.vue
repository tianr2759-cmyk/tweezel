// 统一的顶栏：返回按钮、标题、保存状态与操作区。
<script setup>
import SaveStatus from './SaveStatus.vue'

defineProps({
  title: { type: String, default: '' },
  back: { type: Boolean, default: true }
})
</script>

<template>
  <header class="navbar bg-primary text-primary-content min-h-[3.5rem] px-1 shrink-0 shadow-sm">
    <button v-if="back" tabindex="0" class="btn btn-ghost btn-square" :aria-label="$t('common.back')" :title="$t('common.back')" @click="$router.back()">
      <svg fill="none" viewBox="0 0 24 24" stroke-width="1.5" stroke="currentColor" class="h-5 w-5">
        <path stroke-linecap="round" stroke-linejoin="round" d="M19.5 12h-15m0 0l6.75 6.75M4.5 12l6.75-6.75" />
      </svg>
    </button>
    <h1 class="flex-1 min-w-0 px-2 text-lg font-semibold truncate">{{ title }}</h1>
    <SaveStatus />
    <slot name="actions" />
  </header>
</template>
