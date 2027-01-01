// CodeMirror 6 编辑器封装（基于原版的 vue-codemirror）。
// - 自动换行通过 EditorView.lineWrapping 实现，只改变显示，不修改文本。
// - 扩展数组只在相关设置变化时重建；父组件重渲染不会触发编辑器重配置。
// - 字号、行高、字体通过 CSS 变量作用在编辑器上。
<script setup>
import { computed, shallowRef } from 'vue'
import { Codemirror } from 'vue-codemirror'
import { EditorView } from '@codemirror/view'
import { oneDark } from '@codemirror/theme-one-dark'
import { javascript } from '@codemirror/lang-javascript'
import { css } from '@codemirror/lang-css'
import { useSettings } from '@/stores/settings'

const props = defineProps({
  modelValue: { type: String, default: '' },
  kind: { type: String, default: 'story' },
  placeholder: { type: String, default: '' },
  autofocus: { type: Boolean, default: false }
})
const emit = defineEmits(['update:modelValue', 'ready'])

const settings = useSettings()
const view = shallowRef(null)

const FONT_STACKS = {
  sans: 'system-ui, -apple-system, "PingFang SC", "HarmonyOS Sans SC", "MiSans", "Noto Sans CJK SC", "Source Han Sans SC", "Microsoft YaHei", "Segoe UI", Roboto, sans-serif',
  serif: '"Songti SC", "Noto Serif CJK SC", "Source Han Serif SC", "SimSun", Georgia, "Times New Roman", serif',
  mono: 'ui-monospace, "SFMono-Regular", "Cascadia Mono", Menlo, Consolas, "Noto Sans Mono CJK SC", "Sarasa Mono SC", "Microsoft YaHei", monospace'
}

const wrap = computed(() => {
  if (props.kind === 'js') return settings.editor.wrapJs
  if (props.kind === 'css') return settings.editor.wrapCss
  return settings.editor.wrapStory
})

const language = computed(() => {
  if (props.kind === 'js') return javascript()
  if (props.kind === 'css') return css()
  return null
})

const extensions = computed(() => {
  const list = []
  if (language.value) list.push(language.value)
  if (wrap.value) list.push(EditorView.lineWrapping)
  if (settings.codeDarkTheme) list.push(oneDark)
  return list
})

const styleVars = computed(() => ({
  '--tw-font-size': settings.editor.fontSize + 'px',
  '--tw-line-height': String(settings.editor.lineHeight),
  '--tw-font-family': FONT_STACKS[props.kind === 'story' ? settings.editor.fontFamily : 'mono'] || FONT_STACKS.sans
}))

const onReady = (payload) => {
  view.value = payload.view
  emit('ready', payload)
}

defineExpose({ view })
</script>

<template>
  <div
    class="tw-editor"
    :class="{ 'hide-gutter': !settings.editor.lineNumbers, light: !settings.codeDarkTheme }"
    :style="styleVars"
  >
    <codemirror
      :model-value="modelValue"
      :placeholder="placeholder"
      :autofocus="autofocus"
      :indent-with-tab="true"
      :tab-size="2"
      :extensions="extensions"
      @update:model-value="emit('update:modelValue', $event)"
      @ready="onReady"
    />
  </div>
</template>
