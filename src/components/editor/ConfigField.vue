// 模板设置里的单行输入。
<script setup>
defineProps({
  label: { type: String, default: '' },
  modelValue: { type: String, default: '' }
})
defineEmits(['update:modelValue'])
</script>

<template>
  <label class="form-control">
    <span class="label-text text-xs py-1">{{ label }}</span>
    <input :value="modelValue" type="text" class="input input-bordered input-sm min-h-[44px]" @input="$emit('update:modelValue', $event.target.value)" />
  </label>
</template>