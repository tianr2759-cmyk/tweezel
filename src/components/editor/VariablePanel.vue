// 变量：从当前工程里静态识别故事变量与临时变量，点一下插入。
<script setup>
import { ref, onMounted } from 'vue'
import { scanVariables } from '@/services/sugarCube'
import QuickPanel from './QuickPanel.vue'

const props = defineProps({
  story: { type: Object, default: null }
})
const emit = defineEmits(['close', 'insert'])

const LIMIT = 300
const groups = ref({ story: [], temp: [] })
const custom = ref('')

onMounted(() => {
  const storyVars = new Set()
  const tempVars = new Set()
  const scan = (text) => {
    const found = scanVariables(String(text || ''))
    found.story.forEach((name) => storyVars.add(name))
    found.temp.forEach((name) => tempVars.add(name))
  }
  if (props.story) {
    for (const passage of props.story.passage || []) scan(passage.data)
    scan(props.story.userScript)
  }
  groups.value = { story: [...storyVars].slice(0, LIMIT), temp: [...tempVars].slice(0, LIMIT) }
})

const pick = (name) => {
  emit('insert', name, 'text')
  emit('close')
}

const insertCustom = () => {
  const raw = custom.value.trim()
  if (!raw) return
  pick(/^[$_]/.test(raw) ? raw : '$' + raw)
}
</script>

<template>
  <QuickPanel :title="$t('panel.variable.title')" @close="emit('close')">
    <div class="flex flex-col gap-3">
      <div class="join w-full">
        <input v-model="custom" type="text" :placeholder="$t('panel.variable.custom')" :aria-label="$t('panel.variable.custom')" class="input input-bordered input-sm join-item grow min-h-[44px]" @keydown.enter="!$event.isComposing && insertCustom()" />
        <button type="button" class="btn btn-primary btn-sm join-item min-h-[44px]" @click="insertCustom">{{ $t('panel.variable.insert') }}</button>
      </div>
      <p v-if="groups.story.length === 0 && groups.temp.length === 0" class="text-sm opacity-70">{{ $t('panel.variable.empty') }}</p>
      <div v-if="groups.story.length > 0" class="flex flex-col gap-1">
        <span class="label-text text-xs">{{ $t('panel.variable.story') }}</span>
        <div class="flex flex-wrap gap-1">
          <button v-for="name in groups.story" :key="name" type="button" class="btn btn-ghost btn-sm min-h-[44px] font-normal" @click="pick(name)">{{ name }}</button>
        </div>
      </div>
      <div v-if="groups.temp.length > 0" class="flex flex-col gap-1">
        <span class="label-text text-xs">{{ $t('panel.variable.temp') }}</span>
        <div class="flex flex-wrap gap-1">
          <button v-for="name in groups.temp" :key="name" type="button" class="btn btn-ghost btn-sm min-h-[44px] font-normal" @click="pick(name)">{{ name }}</button>
        </div>
      </div>
    </div>
  </QuickPanel>
</template>
