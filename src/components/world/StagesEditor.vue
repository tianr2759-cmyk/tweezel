// 任务阶段：阶段名称、描述、进入条件与完成方式（每行一种）。
// 只用于规划与查看，不生成任务运行逻辑，也不引入私有任务语法。
<script setup>
import { newId } from '@/services/world/model'
import LinesInput from './LinesInput.vue'

const props = defineProps({
  modelValue: { type: Array, default: () => [] }
})
const emit = defineEmits(['update:modelValue', 'change'])

function write(next) {
  emit('update:modelValue', next)
  emit('change')
}

const update = (index, patch) => write(props.modelValue.map((item, i) => (i === index ? { ...item, ...patch } : item)))
const remove = (index) => write(props.modelValue.filter((item, i) => i !== index))
const add = () => write([...props.modelValue, { id: newId('stage'), name: '', description: '', conditions: '', solutions: [] }])
</script>

<template>
  <section class="mt-4">
    <h2 class="font-semibold text-sm mb-2">{{ $t('world.stages.title') }}</h2>
    <div v-for="(stage, index) in modelValue" :key="stage.id" class="border border-base-300 rounded p-2 mb-2 flex flex-col gap-2">
      <div class="flex gap-2 items-center">
        <input :value="stage.name" type="text" :placeholder="$t('world.stages.name')" :aria-label="$t('world.stages.name')" class="input input-bordered input-sm min-h-[44px] flex-1" @input="update(index, { name: $event.target.value })" />
        <button type="button" class="btn btn-sm btn-ghost min-h-[44px] min-w-[44px]" :aria-label="$t('common.delete')" @click="remove(index)">✕</button>
      </div>
      <textarea :value="stage.description" rows="2" :placeholder="$t('world.stages.description')" :aria-label="$t('world.stages.description')" class="textarea textarea-bordered text-sm" @input="update(index, { description: $event.target.value })"></textarea>
      <textarea :value="stage.conditions" rows="2" :placeholder="$t('world.stages.conditions')" :aria-label="$t('world.stages.conditions')" class="textarea textarea-bordered text-sm" @input="update(index, { conditions: $event.target.value })"></textarea>
      <div>
        <span class="label-text text-xs">{{ $t('world.stages.solutions') }}</span>
        <LinesInput :aria-label="$t('world.stages.solutions')" :model-value="stage.solutions" :rows="3" @update:model-value="update(index, { solutions: $event })" />
      </div>
    </div>
    <button type="button" class="btn btn-sm min-h-[44px]" @click="add">{{ $t('world.stages.add') }}</button>
  </section>
</template>