// 多选对话框：选择关联的段落或资料。选中项直接写回工程资料。
<script setup>
import { ref, computed, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { compact } from '@/services/text'

const props = defineProps({
  open: { type: Boolean, default: false },
  title: { type: String, default: '' },
  options: { type: Array, default: () => [] },
  modelValue: { type: Array, default: () => [] }
})
const emit = defineEmits(['update:open', 'update:modelValue', 'change'])

const { t } = useI18n()
const dialog = ref(null)
const search = ref('')

const filtered = computed(() => {
  const query = compact(search.value)
  if (!query) return props.options
  return props.options.filter((option) => compact(option.name).includes(query))
})

const isSelected = (id) => props.modelValue.includes(id)

function toggle(id) {
  const next = isSelected(id) ? props.modelValue.filter((item) => item !== id) : [...props.modelValue, id]
  emit('update:modelValue', next)
  emit('change')
}

function clear() {
  emit('update:modelValue', [])
  emit('change')
}

function close() {
  emit('update:open', false)
}

watch(() => props.open, (value) => {
  const element = dialog.value
  if (!element) return
  if (value && !element.open) {
    search.value = ''
    element.showModal()
  } else if (!value && element.open) {
    element.close()
  }
})
</script>

<template>
  <dialog ref="dialog" class="modal modal-bottom sm:modal-middle" @close="close">
    <div class="modal-box flex flex-col gap-2 max-h-[80vh]">
      <h3 class="font-bold text-lg pr-8">{{ title }}</h3>
      <input v-model="search" type="text" :placeholder="t('world.picker.search')" :aria-label="t('world.picker.search')" class="input input-bordered w-full min-h-[44px]" />
      <div class="flex-1 min-h-0 overflow-auto flex flex-col">
        <p v-if="filtered.length === 0" class="text-sm opacity-70 p-2">{{ t('world.picker.noMatch') }}</p>
        <label v-for="option in filtered" :key="option.id" class="flex items-center gap-3 px-2 py-2 min-h-[44px] cursor-pointer">
          <input type="checkbox" class="checkbox checkbox-sm" :checked="isSelected(option.id)" @change="toggle(option.id)" />
          <span class="truncate">{{ option.name }}</span>
        </label>
      </div>
      <div class="modal-action mt-0">
        <button type="button" class="btn btn-sm min-h-[44px]" @click="clear">{{ t('world.picker.clear') }}</button>
        <button type="button" class="btn btn-sm btn-primary min-h-[44px]" @click="close">{{ t('world.picker.done') }}</button>
      </div>
    </div>
  </dialog>
</template>