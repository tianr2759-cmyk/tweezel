// 重命名段落：先预览会被改写的静态链接，再由作者决定是否更新。
<script setup>
import { ref, computed, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { planRename } from '@/services/passageLinks'

const props = defineProps({
  open: { type: Boolean, default: false },
  story: { type: Object, default: null },
  pid: { type: String, default: '' },
  proposedName: { type: String, default: '' }
})
const emit = defineEmits(['update:open', 'confirm'])

const { t } = useI18n()
const dialog = ref(null)
const name = ref('')

const current = computed(() => (props.story && Array.isArray(props.story.passage) ? props.story.passage.find((passage) => String(passage.pid) === String(props.pid)) || null : null))
const plan = computed(() => (current.value ? planRename(props.story, props.pid, name.value) : { ok: false, error: 'not_found', changes: [] }))
// 名称还没改时给出中性提示，其余情况才显示错误
const sameHint = computed(() => !plan.value.ok && plan.value.error === 'same')
const errorText = computed(() => (plan.value.ok || sameHint.value ? '' : t('passage.renameError.' + plan.value.error)))

watch(() => props.open, (value) => {
  const element = dialog.value
  if (!element) return
  if (value) {
    // 编辑器里已经输入了新名称时直接沿用，否则从当前名称开始
    name.value = props.proposedName || (current.value ? current.value.name : '')
    if (!element.open) element.showModal()
  } else if (element.open) {
    element.close()
  }
})

function close() {
  emit('update:open', false)
}

function confirm(updateLinks) {
  if (!plan.value.ok) return
  emit('confirm', { name: plan.value.name, updateLinks })
  emit('update:open', false)
}
</script>

<template>
  <dialog ref="dialog" class="modal modal-bottom sm:modal-middle" @close="close">
    <div class="modal-box flex flex-col gap-2 max-h-[80vh]">
      <h3 class="font-bold text-lg pr-8">{{ t('passage.renameTitle') }}</h3>
      <input v-model="name" type="text" :aria-label="t('passage.renameInput')" class="input input-bordered w-full min-h-[44px]" />
      <p v-if="errorText" class="text-sm text-error">{{ errorText }}</p>
      <p v-else-if="sameHint" class="text-xs opacity-70">{{ t('passage.renameSame') }}</p>
      <template v-else>
        <p class="text-sm">{{ t('passage.renamePreview', { count: plan.changes.length }) }}</p>
        <p v-if="plan.changes.length === 0" class="text-xs opacity-70">{{ t('passage.renameNoLinks') }}</p>
        <ul v-else class="flex-1 min-h-0 overflow-auto flex flex-col gap-2">
          <li v-for="(change, index) in plan.changes" :key="index" class="border border-base-300 rounded p-2">
            <div class="text-sm font-medium">{{ change.name }}</div>
            <div class="text-xs opacity-70 break-words">{{ change.snippet }}</div>
            <div class="text-xs break-words">{{ change.before }} → {{ change.after }}</div>
          </li>
        </ul>
        <p class="text-xs opacity-70">{{ t('passage.renameHint') }}</p>
      </template>
      <div class="modal-action mt-0 flex-wrap">
        <button type="button" class="btn btn-sm min-h-[44px]" @click="close">{{ t('common.cancel') }}</button>
        <button v-if="plan.ok && plan.changes.length > 0" type="button" class="btn btn-sm min-h-[44px]" @click="confirm(false)">{{ t('passage.renameOnly') }}</button>
        <button type="button" class="btn btn-sm btn-primary min-h-[44px]" :disabled="!plan.ok" @click="confirm(true)">
          {{ plan.changes.length > 0 ? t('passage.renameAndUpdate') : t('passage.renameConfirm') }}
        </button>
      </div>
    </div>
  </dialog>
</template>