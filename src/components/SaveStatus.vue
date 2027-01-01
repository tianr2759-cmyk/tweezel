// 保存状态指示：未保存 / 保存中 / 已保存 / 保存失败（点击重试）。
<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { saveStatus, session } from '@/services/session'

const { t } = useI18n()

const label = computed(() => ({
  idle: t('save.idle'),
  pending: t('save.pending'),
  saving: t('save.saving'),
  saved: t('save.saved'),
  error: t('save.error')
}[saveStatus.state] || ''))

const retry = () => {
  if (session.flush) session.flush()
}
</script>

<template>
  <button v-if="saveStatus.state === 'error'" class="btn btn-sm btn-error min-h-[36px] mx-1" @click="retry">
    {{ $t('save.error') }}
  </button>
  <span v-else class="flex items-center gap-1.5 px-2 text-xs opacity-80 shrink-0" :title="label" :aria-label="label">
    <span v-if="saveStatus.state === 'saving'" class="loading loading-spinner loading-xs"></span>
    <span v-else-if="saveStatus.state === 'pending'" class="h-2 w-2 rounded-full bg-warning"></span>
    <span v-else class="h-2 w-2 rounded-full bg-success"></span>
    <span class="hidden sm:inline">{{ label }}</span>
  </span>
</template>
