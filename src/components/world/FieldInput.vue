// 按字段描述渲染输入控件。所有输入都直接写入工程资料，不保存第二份数据。
<script setup>
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import PickerDialog from './PickerDialog.vue'
import LinesInput from './LinesInput.vue'

const props = defineProps({
  field: { type: Object, required: true },
  modelValue: { type: [String, Boolean, Array, Number], default: '' },
  options: { type: Array, default: () => [] }
})
const emit = defineEmits(['update:modelValue', 'change'])

const { t } = useI18n()
const pickerOpen = ref(false)

const label = computed(() => t(props.field.labelKey))
const ids = computed(() => (Array.isArray(props.modelValue) ? props.modelValue : []))
const selectedNames = computed(() => props.options.filter((option) => ids.value.includes(option.id)).map((option) => option.name))

function update(value) {
  emit('update:modelValue', value)
  emit('change')
}
</script>

<template>
  <div class="form-control">
    <label v-if="field.type === 'checkbox'" class="flex items-center gap-3 min-h-[44px] cursor-pointer">
      <input type="checkbox" class="checkbox" :checked="modelValue === true" @change="update($event.target.checked)" />
      <span class="text-sm">{{ label }}</span>
    </label>
    <template v-else>
      <label class="label py-1" :for="'world-field-' + field.key"><span class="label-text text-xs">{{ label }}</span></label>
      <input v-if="field.type === 'text'" :id="'world-field-' + field.key" :value="modelValue" type="text" class="input input-bordered w-full min-h-[44px]" @input="update($event.target.value)" />
      <textarea v-else-if="field.type === 'textarea'" :id="'world-field-' + field.key" :value="modelValue" rows="3" class="textarea textarea-bordered w-full text-sm" @input="update($event.target.value)"></textarea>
      <select v-else-if="field.type === 'select'" :id="'world-field-' + field.key" :value="modelValue" class="select select-bordered w-full min-h-[44px]" @change="update($event.target.value)">
        <option v-for="option in field.options" :key="option.value" :value="option.value">{{ t(option.labelKey) }}</option>
      </select>
      <LinesInput v-else-if="field.type === 'tags'" :id="'world-field-' + field.key" :aria-label="label" :model-value="ids" separator="," @update:model-value="update" />
      <select v-else-if="field.type === 'ref'" :id="'world-field-' + field.key" :value="modelValue || ''" class="select select-bordered w-full min-h-[44px]" @change="update($event.target.value || null)">
        <option value="">{{ t('world.none') }}</option>
        <option v-for="option in options" :key="option.id" :value="option.id">{{ option.name }}</option>
      </select>
      <div v-else-if="field.type === 'refs'" class="flex flex-col gap-1">
        <button type="button" class="btn btn-sm min-h-[44px] justify-start" @click="pickerOpen = true">
          {{ selectedNames.length === 0 ? t('world.refs.none') : t('world.refs.count', { count: selectedNames.length }) }}
        </button>
        <p v-if="selectedNames.length > 0" class="text-xs opacity-70 break-words">{{ selectedNames.join('、') }}</p>
        <PickerDialog v-model:open="pickerOpen" :title="label" :options="options" :model-value="ids" @update:model-value="update" />
      </div>
    </template>
  </div>
</template>