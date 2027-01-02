// 物品的相关代码模板：名称 + 代码。只作为资料保存，不会自动写入剧情；作者可以复制后自行粘贴。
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
const add = () => write([...props.modelValue, { name: '', code: '' }])
</script>

<template>
  <div class="flex flex-col gap-2">
    <div v-for="(item, index) in modelValue" :key="index" class="border border-base-300 rounded p-2 flex flex-col gap-2">
      <div class="flex gap-2 items-center">
        <input :value="item.name" type="text" :placeholder="$t('world.items.templateName')" :aria-label="$t('world.items.templateName')" class="input input-bordered input-sm min-h-[44px] flex-1" @input="update(index, 'name', $event.target.value)" />
        <button type="button" class="btn btn-sm btn-ghost min-h-[44px] min-w-[44px]" :aria-label="$t('common.delete')" @click="remove(index)">✕</button>
      </div>
      <textarea :value="item.code" rows="2" :placeholder="$t('world.items.templateCode')" :aria-label="$t('world.items.templateCode')" class="textarea textarea-bordered text-sm font-mono" @input="update(index, 'code', $event.target.value)"></textarea>
    </div>
    <button type="button" class="btn btn-sm min-h-[44px] self-start" @click="add">{{ $t('world.items.addTemplate') }}</button>
  </div>
</template>