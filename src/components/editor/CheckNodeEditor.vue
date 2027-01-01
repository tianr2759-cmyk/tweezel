// 检定节点编辑器（递归）：属性、难度、编号，以及成功、失败、可选的特殊成功与特殊失败分支。
// 父组件传入的是可编辑的表单模型，这里取得引用后直接修改它。
<script setup>
import { computed } from 'vue'

const props = defineProps({
  node: { type: Object, required: true },
  depth: { type: Number, default: 0 },
  branches: { type: Boolean, default: true }
})
defineEmits(['remove'])

const MAX_DEPTH = 5
const branchKeys = ['success', 'failure', 'critical', 'fumble']
const node = computed(() => props.node)

if (!node.value.success) node.value.success = { text: '', children: [] }
if (!node.value.failure) node.value.failure = { text: '', children: [] }
for (const key of branchKeys) {
  if (node.value[key] && !Array.isArray(node.value[key].children)) node.value[key].children = []
}

const hasBranch = (key) => !!node.value[key]
const toggleBranch = (key, on) => {
  node.value[key] = on ? { text: '', children: [] } : null
}
const addChild = (key) => {
  node.value[key].children.push({ attr: '', difficulty: '', id: '', success: { text: '', children: [] }, failure: { text: '', children: [] } })
}
const removeChild = (key, index) => {
  node.value[key].children.splice(index, 1)
}
</script>

<template>
  <div class="border border-base-300 rounded-box p-2 flex flex-col gap-2" :class="depth > 0 ? 'bg-base-200/40' : ''">
    <div v-if="depth > 0" class="flex justify-end">
      <button type="button" class="btn btn-ghost btn-sm min-h-[44px]" @click="$emit('remove')">{{ $t('check.remove') }}</button>
    </div>
    <div class="grid grid-cols-3 gap-2">
      <label class="form-control">
        <span class="label-text text-xs py-1">{{ $t('check.attr') }}</span>
        <input v-model="node.attr" type="text" class="input input-bordered input-sm min-h-[44px]" />
      </label>
      <label class="form-control">
        <span class="label-text text-xs py-1">{{ $t('check.difficulty') }}</span>
        <input v-model="node.difficulty" type="text" inputmode="numeric" class="input input-bordered input-sm min-h-[44px]" />
      </label>
      <label class="form-control">
        <span class="label-text text-xs py-1">{{ $t('check.id') }}</span>
        <input v-model="node.id" type="text" class="input input-bordered input-sm min-h-[44px]" />
      </label>
    </div>
    <template v-if="branches">
      <div v-for="key in branchKeys" :key="key" class="flex flex-col gap-1">
        <label v-if="key === 'critical' || key === 'fumble'" class="label cursor-pointer justify-start gap-2 min-h-[44px]">
          <input type="checkbox" class="checkbox checkbox-sm" :checked="hasBranch(key)" @change="toggleBranch(key, $event.target.checked)" />
          <span class="label-text">{{ $t('check.' + key) }}</span>
        </label>
        <span v-else class="label-text text-xs">{{ $t('check.' + key) }}</span>
        <template v-if="key === 'success' || key === 'failure' || hasBranch(key)">
          <textarea v-model="node[key].text" rows="2" class="textarea textarea-bordered text-sm" />
          <CheckNodeEditor v-for="(child, index) in node[key].children" :key="index" :node="child" :depth="depth + 1" @remove="removeChild(key, index)" />
          <button v-if="depth < MAX_DEPTH" type="button" class="btn btn-ghost btn-sm self-start min-h-[44px]" @click="addChild(key)">{{ $t('check.addChild') }}</button>
        </template>
      </div>
    </template>
  </div>
</template>