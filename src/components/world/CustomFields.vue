// 自定义字段：键值对列表，作者可以自由扩展资料结构。
<script setup>
const props = defineProps({
  modelValue: { type: Array, default: () => [] }
})
const emit = defineEmits(['update:modelValue', 'change'])

function write(next) {
  emit('update:modelValue', next)
  emit('change')
}

const update = (index, key, value) => write(props.modelValue.map((item, i) => (i === index ? { ...item, [key]: value } : item)))
const remove = (index) => write(props.modelValue.filter((item, i) => i !== index))
const add = () => write([...props.modelValue, { key: '', value: '' }])
</script>

<template>
  <div class="flex flex-col gap-2">
    <div v-for="(item, index) in modelValue" :key="index" class="flex gap-2 items-start">
      <input :value="item.key" type="text" :placeholder="$t('world.fields.key')" :aria-label="$t('world.fields.key')" class="input input-bordered input-sm min-h-[44px] w-2/5" @input="update(index, 'key', $event.target.value)" />
      <input :value="item.value" type="text" :placeholder="$t('world.fields.value')" :aria-label="$t('world.fields.value')" class="input input-bordered input-sm min-h-[44px] flex-1" @input="update(index, 'value', $event.target.value)" />
      <button type="button" class="btn btn-sm btn-ghost min-h-[44px] min-w-[44px]" :aria-label="$t('common.delete')" @click="remove(index)">✕</button>
    </div>
    <button type="button" class="btn btn-sm min-h-[44px] self-start" @click="add">{{ $t('world.fields.add') }}</button>
  </div>
</template>