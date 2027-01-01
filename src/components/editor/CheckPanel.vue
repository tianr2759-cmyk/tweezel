// 属性检定生成器：单个检定（可任意层嵌套）与复合检定（AND、OR、自定义表达式）。
// 只生成文本；是否执行、参数含义、结果保存位置都由工程里的宏决定。
<script setup>
import { ref, computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useSettings } from '@/stores/settings'
import { generateCheck, generateCompound, collectCheckIds, findDuplicateIds, extractCheckIds, inspectMacroDefinition, validateTarget, DEFAULT_CHECK_CONFIG } from '@/services/checkGenerator'
import QuickPanel from './QuickPanel.vue'
import CheckNodeEditor from './CheckNodeEditor.vue'
import ConfigField from './ConfigField.vue'

const props = defineProps({
  project: { type: Object, required: true }
})
const emit = defineEmits(['close', 'insert'])
const { t } = useI18n()
const settings = useSettings()

if (!settings.checkConfig.branchTags) settings.checkConfig.branchTags = { ...DEFAULT_CHECK_CONFIG.branchTags }

const newNode = () => ({ attr: '', difficulty: '', id: '', success: { text: '', children: [] }, failure: { text: '', children: [] } })
const kind = ref('single')
const showConfig = ref(false)
const single = ref(newNode())
const compound = ref({ checks: [newNode()], logic: 'or', customExpr: '', success: { text: '', children: [] }, failure: { text: '', children: [] } })

const config = computed(() => settings.checkConfig)
const target = computed(() => (kind.value === 'single' ? single.value : compound.value))
const projectIds = computed(() => {
  const ids = new Set()
  for (const passage of props.project.passage || []) {
    for (const id of extractCheckIds(passage.data, config.value)) ids.add(id)
  }
  return ids
})
const duplicates = computed(() => findDuplicateIds(collectCheckIds(target.value), [...projectIds.value]))
const missing = computed(() => validateTarget(target.value))
const preview = computed(() => {
  try {
    return kind.value === 'single' ? generateCheck(single.value, config.value) : generateCompound(compound.value, config.value)
  } catch (e) {
    return ''
  }
})
const macroInfo = computed(() => inspectMacroDefinition(props.project.userScript, config.value.macro))
const canInsert = computed(() => missing.value.length === 0 && duplicates.value.length === 0 && preview.value.length > 0)

const fieldLabel = (code) => {
  const parts = code.split(':')
  const base = t('check.' + parts[0])
  return parts.length > 1 ? base + ' #' + (Number(parts[1]) + 1) : base
}
const missingText = computed(() => t('check.missing', { fields: missing.value.map(fieldLabel).join('、') }))
const duplicateText = computed(() => t('check.duplicate', { ids: duplicates.value.join(', ') }))

const addCheck = () => {
  compound.value.checks.push(newNode())
}
const removeCheck = (index) => {
  compound.value.checks.splice(index, 1)
}
const addBlockChild = (block) => {
  block.children.push(newNode())
}
const removeBlockChild = (block, index) => {
  block.children.splice(index, 1)
}
const insert = () => {
  if (!canInsert.value) return
  emit('insert', preview.value, 'text')
  emit('close')
}
</script>

<template>
  <QuickPanel :title="$t('check.title')" @close="emit('close')">
    <div class="flex flex-col gap-3">
      <div class="flex gap-1">
        <button type="button" class="btn btn-sm flex-1 min-h-[44px]" :class="kind === 'single' ? 'btn-primary' : 'btn-ghost'" @click="kind = 'single'">{{ $t('check.single') }}</button>
        <button type="button" class="btn btn-sm flex-1 min-h-[44px]" :class="kind === 'compound' ? 'btn-primary' : 'btn-ghost'" @click="kind = 'compound'">{{ $t('check.compound') }}</button>
      </div>

      <button type="button" class="btn btn-ghost btn-sm self-start min-h-[44px]" @click="showConfig = !showConfig">{{ $t('check.config') }}</button>
      <div v-if="showConfig" class="flex flex-col gap-2 border border-base-300 rounded-box p-2">
        <ConfigField :label="$t('check.macro')" :model-value="settings.checkConfig.macro" @update:model-value="settings.checkConfig.macro = $event" />
        <ConfigField :label="$t('check.open')" :model-value="settings.checkConfig.open" @update:model-value="settings.checkConfig.open = $event" />
        <ConfigField :label="$t('check.close')" :model-value="settings.checkConfig.close" @update:model-value="settings.checkConfig.close = $event" />
        <ConfigField :label="$t('check.failureTag')" :model-value="settings.checkConfig.branchTags.failure" @update:model-value="settings.checkConfig.branchTags.failure = $event" />
        <ConfigField :label="$t('check.criticalTag')" :model-value="settings.checkConfig.branchTags.critical" @update:model-value="settings.checkConfig.branchTags.critical = $event" />
        <ConfigField :label="$t('check.fumbleTag')" :model-value="settings.checkConfig.branchTags.fumble" @update:model-value="settings.checkConfig.branchTags.fumble = $event" />
        <ConfigField :label="$t('check.resultExpr')" :model-value="settings.checkConfig.resultExpr" @update:model-value="settings.checkConfig.resultExpr = $event" />
        <ConfigField :label="$t('check.ifOpen')" :model-value="settings.checkConfig.ifOpen" @update:model-value="settings.checkConfig.ifOpen = $event" />
        <ConfigField :label="$t('check.elseTag')" :model-value="settings.checkConfig.elseTag" @update:model-value="settings.checkConfig.elseTag = $event" />
        <ConfigField :label="$t('check.ifClose')" :model-value="settings.checkConfig.ifClose" @update:model-value="settings.checkConfig.ifClose = $event" />
        <button type="button" class="btn btn-ghost btn-sm self-start min-h-[44px]" @click="settings.resetCheckConfig()">{{ $t('check.resetConfig') }}</button>
      </div>

      <CheckNodeEditor v-if="kind === 'single'" :node="single" />

      <template v-else>
        <CheckNodeEditor v-for="(check, index) in compound.checks" :key="index" :node="check" :depth="1" :branches="false" @remove="removeCheck(index)" />
        <button type="button" class="btn btn-ghost btn-sm self-start min-h-[44px]" @click="addCheck">{{ $t('check.addCheck') }}</button>
        <label class="form-control">
          <span class="label-text text-xs py-1">{{ $t('check.logic') }}</span>
          <select v-model="compound.logic" class="select select-bordered select-sm min-h-[44px]">
            <option value="or">{{ $t('check.or') }}</option>
            <option value="and">{{ $t('check.and') }}</option>
            <option value="custom">{{ $t('check.custom') }}</option>
          </select>
        </label>
        <label v-if="compound.logic === 'custom'" class="form-control">
          <span class="label-text text-xs py-1">{{ $t('check.customExpr') }}</span>
          <input v-model="compound.customExpr" type="text" class="input input-bordered input-sm min-h-[44px]" />
        </label>
        <div v-for="key in ['success', 'failure']" :key="key" class="flex flex-col gap-1">
          <span class="label-text text-xs">{{ $t('check.' + key) }}</span>
          <textarea v-model="compound[key].text" rows="2" class="textarea textarea-bordered text-sm" />
          <CheckNodeEditor v-for="(child, index) in compound[key].children" :key="index" :node="child" :depth="1" @remove="removeBlockChild(compound[key], index)" />
          <button type="button" class="btn btn-ghost btn-sm self-start min-h-[44px]" @click="addBlockChild(compound[key])">{{ $t('check.addChild') }}</button>
        </div>
      </template>

      <p class="text-xs" :class="macroInfo.defined ? 'text-success' : 'text-warning'">{{ macroInfo.defined ? $t('check.defined', { macro: config.macro }) : $t('check.notDefined', { macro: config.macro }) }}</p>
      <p class="text-xs opacity-70">{{ $t('check.assumption') }}</p>
      <p class="text-xs opacity-70">{{ $t('check.notExecuted') }}</p>

      <div class="flex flex-col gap-1">
        <span class="label-text text-xs">{{ $t('check.preview') }}</span>
        <pre class="text-xs bg-base-200 p-2 rounded-box whitespace-pre-wrap break-all max-h-40 overflow-auto">{{ preview }}</pre>
      </div>
      <p v-if="missing.length > 0" class="text-xs text-warning">{{ missingText }}</p>
      <p v-if="duplicates.length > 0" class="text-xs text-error">{{ duplicateText }}</p>
      <button type="button" class="btn btn-primary min-h-[44px]" :disabled="!canInsert" @click="insert">{{ $t('check.insert') }}</button>
    </div>
  </QuickPanel>
</template>