// 列表型文本输入：把数组显示成分隔文本，编辑时保留用户正在输入的原始文本（含末尾分隔符）。
<script setup>
import { ref, watch } from 'vue'

const props = defineProps({
  modelValue: { type: Array, default: () => [] },
  separator: { type: String, default: '\n' },
  placeholder: { type: String, default: '' },
  rows: { type: Number, default: 2 },
  id: { type: String, default: '' },
  ariaLabel: { type: String, default: '' }
})
const emit = defineEmits(['update:modelValue', 'change'])

const join = (list) => (Array.isArray(list) ? list.join(props.separator) : '')
const split = (text) => {
  const parts = String(text).split(props.separator === ',' ? /[,\n]/ : /\n/)
  const out = []
  for (const part of parts) {
    const item = part.trim()
    if (item && !out.includes(item)) out.push(item)
  }
  return out
}

const text = ref(join(props.modelValue))
let lastEmitted = join(props.modelValue)

// 外部改动（例如撤销）才回写文本；自己发出的更新不回写，避免打断输入。
watch(() => props.modelValue, (value) => {
  const joined = join(value)
  if (joined === lastEmitted) return
  text.value = joined
  lastEmitted = joined
})

function onInput(event) {
  text.value = event.target.value
  const next = split(text.value)
  lastEmitted = join(next)
  emit('update:modelValue', next)
  emit('change')
}
</script>

<template>
  <textarea :id="id" :aria-label="ariaLabel" :value="text" :rows="rows" :placeholder="placeholder" class="textarea textarea-bordered w-full text-sm" @input="onInput"></textarea>
</template>