// 全局确认弹窗。配合 composables/confirm.js 使用。
<script setup>
import { ref, watch, nextTick } from 'vue'
import { useConfirm } from '@/composables/confirm'

const { state, settle } = useConfirm()
const dialog = ref(null)

watch(
  () => state.open,
  async (open) => {
    await nextTick()
    if (!dialog.value) return
    if (open && !dialog.value.open) dialog.value.showModal()
    if (!open && dialog.value.open) dialog.value.close()
  }
)
</script>

<template>
  <dialog ref="dialog" class="modal modal-bottom sm:modal-middle" @cancel.prevent="settle(false)">
    <div class="modal-box">
      <h3 class="font-bold text-lg pr-8">{{ state.title }}</h3>
      <p class="py-3 whitespace-pre-line break-words">{{ state.message }}</p>
      <div class="modal-action">
        <button class="btn btn-ghost min-h-[44px]" @click="settle(false)">{{ state.cancelText || $t('common.cancel') }}</button>
        <button class="btn min-h-[44px]" :class="state.danger ? 'btn-error' : 'btn-primary'" @click="settle(true)">
          {{ state.confirmText || $t('common.confirm') }}
        </button>
      </div>
    </div>
  </dialog>
</template>
