// 相邻地点：目标地点、通道类型、旅行时间、通行条件与备注。
// 只记录编辑阶段的资料，不生成也不改变游戏内的地图运行逻辑。
<script setup>
import { linkKindOptions } from '@/services/world/schema'

const props = defineProps({
  modelValue: { type: Array, default: () => [] },
  options: { type: Array, default: () => [] }
})
const emit = defineEmits(['update:modelValue', 'change'])

const kinds = linkKindOptions()

function write(next) {
  emit('update:modelValue', next)
  emit('change')
}

const update = (index, patch) => write(props.modelValue.map((item, i) => (i === index ? { ...item, ...patch } : item)))
const remove = (index) => write(props.modelValue.filter((item, i) => i !== index))
const add = () => write([...props.modelValue, { toId: '', kind: 'road', travelTime: '', condition: '', note: '' }])
</script>

<template>
  <section class="mt-4">
    <h2 class="font-semibold text-sm mb-2">{{ $t('world.neighbors.title') }}</h2>
    <p v-if="modelValue.length === 0" class="text-xs opacity-70 mb-2">{{ $t('world.neighbors.empty') }}</p>
    <div v-for="(link, index) in modelValue" :key="index" class="border border-base-300 rounded p-2 mb-2 flex flex-col gap-2">
      <div class="flex gap-2 items-center">
        <select :value="link.toId" :aria-label="$t('world.neighbors.target')" class="select select-bordered select-sm min-h-[44px] flex-1" @change="update(index, { toId: $event.target.value })">
          <option value="">{{ $t('world.none') }}</option>
          <option v-for="option in options" :key="option.id" :value="option.id">{{ option.name }}</option>
        </select>
        <button type="button" class="btn btn-sm btn-ghost min-h-[44px] min-w-[44px]" :aria-label="$t('common.delete')" @click="remove(index)">✕</button>
      </div>
      <select :value="link.kind" :aria-label="$t('world.neighbors.kind')" class="select select-bordered select-sm min-h-[44px]" @change="update(index, { kind: $event.target.value })">
        <option v-for="kind in kinds" :key="kind.value" :value="kind.value">{{ $t(kind.labelKey) }}</option>
      </select>
      <input :value="link.travelTime" type="text" :placeholder="$t('world.neighbors.travelTime')" :aria-label="$t('world.neighbors.travelTime')" class="input input-bordered input-sm min-h-[44px]" @input="update(index, { travelTime: $event.target.value })" />
      <input :value="link.condition" type="text" :placeholder="$t('world.neighbors.condition')" :aria-label="$t('world.neighbors.condition')" class="input input-bordered input-sm min-h-[44px]" @input="update(index, { condition: $event.target.value })" />
      <input :value="link.note" type="text" :placeholder="$t('world.neighbors.note')" :aria-label="$t('world.neighbors.note')" class="input input-bordered input-sm min-h-[44px]" @input="update(index, { note: $event.target.value })" />
    </div>
    <button type="button" class="btn btn-sm min-h-[44px]" @click="add">{{ $t('world.neighbors.add') }}</button>
  </section>
</template>