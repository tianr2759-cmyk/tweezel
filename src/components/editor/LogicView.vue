// 段落内部逻辑的只读视图：结构树 + 源代码定位。不会修改正文。
<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useSettings } from '@/stores/settings'
import { analyzePassageLogic } from '@/services/passageLogic'

const props = defineProps({
  text: { type: String, default: '' }
})
const emit = defineEmits(['locate'])

const { t } = useI18n()
const settings = useSettings()

const analysis = computed(() => analyzePassageLogic(props.text, {
  checkMacro: settings.checkConfig.macro,
  branchTags: Object.values(settings.checkConfig.branchTags || {})
}))

const rows = computed(() => {
  const list = []
  const walk = (children, depth) => {
    for (const node of children) {
      list.push({ key: 'n' + node.from + ':' + node.to, depth, node, branch: null })
      if (node.branches) {
        for (const branch of node.branches) {
          list.push({ key: 'b' + branch.from + ':' + branch.to, depth: depth + 1, node: null, branch })
          walk(branch.children, depth + 2)
        }
      } else if (node.children) {
        walk(node.children, depth + 1)
      }
    }
  }
  walk(analysis.value.root.children, 0)
  return list
})

const connectorLabel = (connector) => (connector === 'and' ? t('logic.and') : (connector === 'or' ? t('logic.or') : ''))

const conditionText = (condition) => {
  if (!condition) return ''
  return condition.parts
    .map((part, index) => part.raw + (index < condition.parts.length - 1 && part.connector ? ' ' + connectorLabel(part.connector) + ' ' : ''))
    .join('')
}

const nodeLabel = (node) => {
  if (node.type === 'if') return t('logic.if')
  if (node.type === 'check') return t('logic.check') + ' <<' + node.macro + '>>'
  if (node.type === 'option') return t('logic.option')
  if (node.type === 'text') return t('logic.text')
  if (node.type === 'block') return t('logic.block') + ' <<' + node.macro + '>>'
  if (node.type === 'javascript') return t('logic.javascript')
  if (node.type === 'macro') return '<<' + node.macro + '>>'
  return t('logic.unknown')
}

const nodeDetail = (node) => {
  if (node.type === 'if') return conditionText(node.condition)
  if (node.type === 'check' || node.type === 'block' || node.type === 'macro') return node.args || ''
  if (node.type === 'option') return node.target || node.raw
  if (node.type === 'text') return node.text
  return node.raw
}

const branchLabel = (branch) => {
  const key = 'logic.' + branch.kind
  const label = t(key)
  return label === key ? branch.kind : label
}

const isWarning = (row) => !!row.node && (row.node.type === 'unknown' || row.node.type === 'javascript')

const locate = (row) => {
  const target = row.node || row.branch
  if (target) emit('locate', { from: target.from, to: target.to })
}
</script>

<template>
  <div class="flex flex-col gap-2">
    <p class="text-xs opacity-70">{{ t('logic.hint') }}</p>
    <p class="text-xs" :class="analysis.limits.length > 0 ? 'text-warning' : 'opacity-70'">
      {{ analysis.limits.length > 0 ? t('logic.limits', { count: analysis.limits.length }) : t('logic.limitsNone') }}
    </p>
    <p v-if="rows.length === 0" class="text-sm opacity-70">{{ t('logic.empty') }}</p>
    <ul v-else class="flex flex-col gap-1">
      <li v-for="row in rows" :key="row.key">
        <button
          type="button"
          class="w-full text-left py-2 pr-2 rounded hover:bg-black/20 flex flex-col gap-0.5 min-h-[44px]"
          :style="{ paddingLeft: 8 + row.depth * 14 + 'px' }"
          @click="locate(row)"
        >
          <span class="text-xs font-medium flex flex-wrap items-center gap-2">
            <span>{{ row.node ? nodeLabel(row.node) : branchLabel(row.branch) }}</span>
            <span v-if="isWarning(row)" class="badge badge-sm badge-warning">{{ t('logic.limitBadge') }}</span>
            <span class="opacity-60">{{ (row.node || row.branch).line }}</span>
          </span>
          <span class="text-xs opacity-70 break-words">{{ row.node ? nodeDetail(row.node) : conditionText(row.branch.condition) }}</span>
        </button>
      </li>
    </ul>
  </div>
</template>