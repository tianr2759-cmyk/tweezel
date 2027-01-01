// CodeMirror 6 编辑器封装（基于原版的 vue-codemirror）。
// - 自动换行通过 EditorView.lineWrapping 实现，只改变显示，不修改文本。
// - 剧情模式：隐藏行号，弱化宏、变量、链接等代码，突出正文；可折叠成对的宏块。
// - 代码模式：行号、语法高亮、代码折叠、搜索与替换。
// - 两种模式共享同一份文档与光标，切换时只重配置扩展。
<script setup>
import { computed, shallowRef } from 'vue'
import { Codemirror } from 'vue-codemirror'
import { EditorView, Decoration, ViewPlugin } from '@codemirror/view'
import { RangeSetBuilder } from '@codemirror/state'
import { oneDark } from '@codemirror/theme-one-dark'
import { javascript } from '@codemirror/lang-javascript'
import { css } from '@codemirror/lang-css'
import { foldService } from '@codemirror/language'
import { useSettings } from '@/stores/settings'
import { sugarCubeLanguage } from '@/services/sugarCubeLanguage'
import { tokenize } from '@/services/sugarCube'
import { snippetStatus } from '@/services/editorActions'

const props = defineProps({
  modelValue: { type: String, default: '' },
  kind: { type: String, default: 'story' },
  mode: { type: String, default: 'story' },
  placeholder: { type: String, default: '' },
  autofocus: { type: Boolean, default: false }
})
const emit = defineEmits(['update:modelValue', 'ready', 'snippet'])

const settings = useSettings()
const view = shallowRef(null)

const FONT_STACKS = {
  sans: 'system-ui, -apple-system, "PingFang SC", "HarmonyOS Sans SC", "MiSans", "Noto Sans CJK SC", "Source Han Sans SC", "Microsoft YaHei", "Segoe UI", Roboto, sans-serif',
  serif: '"Songti SC", "Noto Serif CJK SC", "Source Han Serif SC", "SimSun", Georgia, "Times New Roman", serif',
  mono: 'ui-monospace, "SFMono-Regular", "Cascadia Mono", Menlo, Consolas, "Noto Sans Mono CJK SC", "Sarasa Mono SC", "Microsoft YaHei", monospace'
}

const isStory = computed(() => props.kind === 'story')
const isCode = computed(() => isStory.value && props.mode === 'code')

const wrap = computed(() => {
  if (props.kind === 'js') return settings.editor.wrapJs
  if (props.kind === 'css') return settings.editor.wrapCss
  return settings.editor.wrapStory
})

const language = computed(() => {
  if (props.kind === 'js') return javascript()
  if (props.kind === 'css') return css()
  return isCode.value ? sugarCubeLanguage : null
})

// 剧情模式：只为可见行加装饰，不扫描整篇文档。
const TOKEN_CLASS = {
  macro: 'tw-tok-macro',
  macroClose: 'tw-tok-macro',
  variable: 'tw-tok-variable',
  temp: 'tw-tok-temp',
  link: 'tw-tok-link',
  html: 'tw-tok-html',
  comment: 'tw-tok-comment'
}

function buildDecorations(editorView) {
  const builder = new RangeSetBuilder()
  const doc = editorView.state.doc
  for (const range of editorView.visibleRanges) {
    let pos = range.from
    while (pos <= range.to) {
      const line = doc.lineAt(pos)
      for (const token of tokenize(line.text)) {
        const cls = TOKEN_CLASS[token.type]
        if (!cls) continue
        const from = line.from + token.from
        const to = line.from + token.to
        if (to <= range.from || from >= range.to) continue
        builder.add(from, to, Decoration.mark({ class: cls }))
      }
      if (line.to >= doc.length) break
      pos = line.to + 1
    }
  }
  return builder.finish()
}

const storyDecorations = ViewPlugin.fromClass(class {
  constructor(editorView) {
    this.decorations = buildDecorations(editorView)
  }

  update(update) {
    if (update.docChanged || update.viewportChanged) this.decorations = buildDecorations(update.view)
  }
}, { decorations: (plugin) => plugin.decorations })

// 折叠成对的宏块：<<name ...>> ... <</name>>。向前查找有上限，找不到配对就不折叠。
const OPEN_TAG = /^\s*<<([A-Za-z_][A-Za-z0-9_]*)(?![A-Za-z0-9_])[\s\S]*?>>/
const FOLD_LIMIT = 20000

function findClose(text, name) {
  const open = new RegExp('<<' + name + '(?![A-Za-z0-9_])', 'g')
  const close = new RegExp('<</' + name + '>>', 'g')
  let depth = 1
  let pos = 0
  while (pos < text.length) {
    open.lastIndex = pos
    close.lastIndex = pos
    const nextOpen = open.exec(text)
    const nextClose = close.exec(text)
    const openAt = nextOpen ? nextOpen.index : Infinity
    const closeAt = nextClose ? nextClose.index : Infinity
    if (openAt === Infinity && closeAt === Infinity) return -1
    if (closeAt <= openAt) {
      depth--
      if (depth === 0) return closeAt
      pos = closeAt + nextClose[0].length
    } else {
      depth++
      pos = openAt + nextOpen[0].length
    }
  }
  return -1
}

const macroFold = foldService.of((state, lineStart, lineEnd) => {
  const match = OPEN_TAG.exec(state.doc.sliceString(lineStart, lineEnd))
  if (!match) return null
  const openEnd = lineStart + match[0].length
  const closeStart = findClose(state.doc.sliceString(openEnd, openEnd + FOLD_LIMIT), match[1])
  if (closeStart <= 0) return null
  return { from: openEnd, to: openEnd + closeStart }
})

let lastSnippet = { active: false, hasNext: false, hasPrev: false }
const snippetListener = EditorView.updateListener.of((update) => {
  const status = snippetStatus(update.view)
  if (status.active !== lastSnippet.active || status.hasNext !== lastSnippet.hasNext || status.hasPrev !== lastSnippet.hasPrev) {
    lastSnippet = status
    emit('snippet', status)
  }
})

// 扩展数组只在相关设置变化时重建；父组件重渲染不会触发编辑器重配置。
const extensions = computed(() => {
  const list = [snippetListener]
  if (language.value) list.push(language.value)
  if (wrap.value) list.push(EditorView.lineWrapping)
  if (settings.codeDarkTheme) list.push(oneDark)
  // 两种模式都可以折叠成对的宏块；剧情模式额外加装饰
  if (isStory.value) {
    list.push(macroFold)
    if (!isCode.value) list.push(storyDecorations)
  }
  return list
})

const wrapperClass = computed(() => ({
  'story-mode': isStory.value && !isCode.value,
  'hide-line-numbers': !(settings.editor.lineNumbers || isCode.value),
  light: !settings.codeDarkTheme
}))

const styleVars = computed(() => ({
  '--tw-font-size': settings.editor.fontSize + 'px',
  '--tw-line-height': String(settings.editor.lineHeight),
  '--tw-font-family': FONT_STACKS[props.kind === 'story' ? settings.editor.fontFamily : 'mono'] || FONT_STACKS.sans
}))

const onReady = (payload) => {
  view.value = payload.view
  emit('ready', payload)
}

const focus = () => {
  if (view.value) view.value.focus()
}

defineExpose({ view, focus })
</script>

<template>
  <div class="tw-editor" :class="wrapperClass" :style="styleVars">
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
