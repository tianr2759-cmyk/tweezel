// 时间与日期的记录方式，以及 NPC 日程与营业时间的集中查看。
// 只记录作者自己的规则；编辑器不引入统一的时间系统或世界模拟器。
// 修改通过事件交给父组件写入，这里不直接改动传入的数据。
<script setup>
const props = defineProps({
  time: { type: Object, default: () => ({ variable: '', format: '', start: '', notes: '' }) },
  npcs: { type: Array, default: () => [] }
})
const emit = defineEmits(['update:time', 'update:npc', 'change'])

function updateTime(key, value) {
  emit('update:time', { ...props.time, [key]: value })
  emit('change')
}

function updateNpc(npc, key, value) {
  emit('update:npc', { id: npc.id, key, value })
  emit('change')
}
</script>

<template>
  <div class="flex-1 min-h-0 overflow-auto px-2 pb-8 flex flex-col gap-4">
    <p class="text-xs opacity-70 pt-2">{{ $t('world.time.hint') }}</p>

    <section class="flex flex-col gap-2">
      <h2 class="font-semibold text-sm">{{ $t('world.time.settings') }}</h2>
      <label class="form-control">
        <span class="label-text text-xs py-1">{{ $t('world.time.variable') }}</span>
        <input :value="time.variable" type="text" :aria-label="$t('world.time.variable')" class="input input-bordered min-h-[44px]" @input="updateTime('variable', $event.target.value)" />
      </label>
      <label class="form-control">
        <span class="label-text text-xs py-1">{{ $t('world.time.format') }}</span>
        <input :value="time.format" type="text" :aria-label="$t('world.time.format')" class="input input-bordered min-h-[44px]" @input="updateTime('format', $event.target.value)" />
      </label>
      <label class="form-control">
        <span class="label-text text-xs py-1">{{ $t('world.time.start') }}</span>
        <input :value="time.start" type="text" :aria-label="$t('world.time.start')" class="input input-bordered min-h-[44px]" @input="updateTime('start', $event.target.value)" />
      </label>
      <label class="form-control">
        <span class="label-text text-xs py-1">{{ $t('world.time.notes') }}</span>
        <textarea :value="time.notes" rows="2" :aria-label="$t('world.time.notes')" class="textarea textarea-bordered text-sm" @input="updateTime('notes', $event.target.value)"></textarea>
      </label>
    </section>

    <section class="flex flex-col gap-2">
      <h2 class="font-semibold text-sm">{{ $t('world.time.npc') }}</h2>
      <p class="text-xs opacity-70">{{ $t('world.time.npcHint') }}</p>
      <p v-if="npcs.length === 0" class="text-sm">{{ $t('world.time.noNpc') }}</p>
      <div v-for="npc in npcs" :key="npc.id" class="border border-base-300 rounded p-2 flex flex-col gap-2">
        <span class="font-medium text-sm">{{ npc.name || $t('world.unnamed') }}</span>
        <input :value="npc.businessHours" type="text" :placeholder="$t('world.f.businessHours')" :aria-label="$t('world.f.businessHours') + '：' + (npc.name || $t('world.unnamed'))" class="input input-bordered input-sm min-h-[44px]" @input="updateNpc(npc, 'businessHours', $event.target.value)" />
        <textarea :value="npc.schedule" rows="2" :placeholder="$t('world.f.schedule')" :aria-label="$t('world.f.schedule') + '：' + (npc.name || $t('world.unnamed'))" class="textarea textarea-bordered text-sm" @input="updateNpc(npc, 'schedule', $event.target.value)"></textarea>
      </div>
    </section>
  </div>
</template>