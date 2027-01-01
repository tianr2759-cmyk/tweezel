// 历史版本面板：创建手动版本、查看、恢复、删除。
<script setup>
import { ref, watch, computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { storyData } from '@/stores/story'
import { session } from '@/services/session'
import { confirm } from '@/composables/confirm'
import { toast } from '@/services/toast'
import { formatBytes } from '@/services/text'

const props = defineProps({
  ifid: { type: String, required: true }
})

const { t, locale } = useI18n()
const story = storyData()
const snapshots = ref([])
const label = ref('')

const available = computed(() => !!(session.storage && session.storage.snapshotsAvailable()))
const dateFormat = computed(() => new Intl.DateTimeFormat(locale.value, { dateStyle: 'medium', timeStyle: 'short' }))
const formatTime = (ms) => dateFormat.value.format(new Date(ms))
const typeLabel = (type) => ({ auto: t('history.typeAuto'), manual: t('history.typeManual'), safety: t('history.typeSafety') }[type] || type)

async function refresh() {
  if (!available.value) {
    snapshots.value = []
    return
  }
  try {
    snapshots.value = await session.storage.listSnapshots(props.ifid)
  } catch (e) {
    snapshots.value = []
  }
}

watch(() => props.ifid, refresh, { immediate: true })

async function create() {
  const target = story.story.find((s) => s.ifid === props.ifid)
  if (!target) return
  try {
    await session.history.snapshot(target, { type: 'manual', label: label.value.trim() })
    label.value = ''
    toast.success(t('common.done'))
    await refresh()
  } catch (e) {
    toast.error(t('history.failed'))
  }
}

async function restore(snapshot) {
  const ok = await confirm({
    title: t('history.restore'),
    message: t('history.restoreConfirm', { time: formatTime(snapshot.createdAt) }),
    confirmText: t('history.restore'),
    cancelText: t('common.cancel')
  })
  if (!ok) return
  try {
    await session.history.restore(story, snapshot.id, { label: t('history.typeSafety') })
    if (session.touch) session.touch()
    if (session.flush) await session.flush()
    toast.success(t('history.restored'))
    await refresh()
  } catch (e) {
    toast.error(t('history.restoreFailed'))
  }
}

async function remove(snapshot) {
  const ok = await confirm({
    title: t('history.delete'),
    message: t('history.deleteConfirm', { time: formatTime(snapshot.createdAt) }),
    confirmText: t('common.delete'),
    cancelText: t('common.cancel'),
    danger: true
  })
  if (!ok) return
  try {
    await session.storage.deleteSnapshot(snapshot.id)
    toast.success(t('history.deleted'))
    await refresh()
  } catch (e) {
    toast.error(t('history.restoreFailed'))
  }
}
</script>

<template>
  <div class="flex flex-col gap-3">
    <p v-if="!available" class="alert alert-warning text-sm">{{ $t('history.unavailable') }}</p>
    <template v-else>
      <div class="join w-full">
        <input v-model="label" type="text" :placeholder="$t('history.labelPlaceholder')" class="input input-bordered join-item grow min-h-[44px]" />
        <button class="btn btn-primary join-item min-h-[44px]" @click="create">{{ $t('history.create') }}</button>
      </div>
      <p v-if="snapshots.length === 0" class="text-sm opacity-70">{{ $t('history.empty') }}</p>
      <ul v-else class="flex flex-col divide-y divide-base-300 border border-base-300 rounded-box">
        <li v-for="snapshot in snapshots" :key="snapshot.id" class="p-3 flex flex-col gap-2">
          <div class="flex flex-wrap items-center gap-2">
            <span class="badge badge-sm" :class="snapshot.type === 'manual' ? 'badge-primary' : snapshot.type === 'safety' ? 'badge-warning' : 'badge-ghost'">
              {{ typeLabel(snapshot.type) }}
            </span>
            <span class="text-sm font-medium">{{ formatTime(snapshot.createdAt) }}</span>
          </div>
          <p v-if="snapshot.label" class="text-sm break-words">{{ snapshot.label }}</p>
          <p class="text-xs opacity-70">{{ $t('history.passages', { count: snapshot.passageCount }) }} · {{ formatBytes(snapshot.bytes) }}</p>
          <div class="flex gap-2">
            <button class="btn btn-sm min-h-[40px]" @click="restore(snapshot)">{{ $t('history.restore') }}</button>
            <button class="btn btn-sm btn-ghost min-h-[40px]" @click="remove(snapshot)">{{ $t('history.delete') }}</button>
          </div>
        </li>
      </ul>
    </template>
  </div>
</template>
