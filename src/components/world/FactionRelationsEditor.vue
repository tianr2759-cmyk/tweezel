// 势力关系：对方势力、关系或态度、备注。只作为资料保存，不生成任何游戏内逻辑。
<script setup>
const props = defineProps({
  modelValue: { type: Array, default: () => [] },
  options: { type: Array, default: () => [] }
})
const emit = defineEmits(['update:modelValue', 'change'])

function write(next) {
  emit('update:modelValue', next)
  emit('change')
}

const update = (index, patch) => write(props.modelValue.map((item, i) => (i === index ? { ...item, ...patch } : item)))
const remove = (index) => write(props.modelValue.filter((item, i) => i !== index))
const add = () => write([...props.modelValue, { toId: '', standing: '', note: '' }])
</script>

<template>
  <section class="mt-4">
    <h2 class="font-semibold text-sm mb-2">{{ $t('world.factions.relations') }}</h2>
    <p v-if="modelValue.length === 0" class="text-xs opacity-70 mb-2">{{ $t('world.factions.empty') }}</p>
    <div v-for="(relation, index) in modelValue" :key="index" class="border border-base-300 rounded p-2 mb-2 flex flex-col gap-2">
      <div class="flex gap-2 items-center">
        <select :value="relation.toId" :aria-label="$t('world.f.relationTarget')" class="select select-bordered select-sm min-h-[44px] flex-1" @change="update(index, { toId: $event.target.value })">
          <option value="">{{ $t('world.none') }}</option>
          <option v-for="option in options" :key="option.id" :value="option.id">{{ option.name }}</option>
        </select>
        <button type="button" class="btn btn-sm btn-ghost min-h-[44px] min-w-[44px]" :aria-label="$t('common.delete')" @click="remove(index)">✕</button>
      </div>
      <input :value="relation.standing" type="text" :placeholder="$t('world.f.standing')" :aria-label="$t('world.f.standing')" class="input input-bordered input-sm min-h-[44px]" @input="update(index, { standing: $event.target.value })" />
      <input :value="relation.note" type="text" :placeholder="$t('world.f.notes')" :aria-label="$t('world.f.notes')" class="input input-bordered input-sm min-h-[44px]" @input="update(index, { note: $event.target.value })" />
    </div>
    <button type="button" class="btn btn-sm min-h-[44px]" @click="add">{{ $t('world.factions.add') }}</button>
  </section>
</template>