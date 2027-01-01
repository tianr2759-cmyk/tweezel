// 工具栏上方的快捷面板容器：一层结构，不遮挡工具栏。
<script setup>
defineProps({
  title: { type: String, default: '' }
})
defineEmits(['close'])
</script>

<template>
  <section class="flex flex-col max-h-[45vh] border-t border-base-300 bg-base-100 shrink-0" :aria-label="title">
    <header class="flex items-center justify-between gap-2 px-3 py-1 border-b border-base-300 shrink-0">
      <h2 class="text-sm font-semibold truncate">{{ title }}</h2>
      <button type="button" class="btn btn-ghost btn-sm min-h-[44px] min-w-[44px]" :aria-label="$t('panel.close')" @click="$emit('close')">✕</button>
    </header>
    <div class="p-3 overflow-auto">
      <slot />
    </div>
  </section>
</template>
