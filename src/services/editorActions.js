// 编辑器动作：在光标处插入文本或代码片段、包裹选区、占位符跳转、撤销重做、缩进、搜索。
// 所有动作都直接派发 CodeMirror 事务，不经过 Vue 的 v-model，因此不会重置编辑器状态。
// 组合输入进行中（view.composing）不执行任何动作，避免打断输入法。

import { Transaction } from '@codemirror/state'
import { snippet, nextSnippetField, prevSnippetField, clearSnippet, hasNextSnippetField, hasPrevSnippetField } from '@codemirror/autocomplete'
import { undo, redo, indentMore, indentLess } from '@codemirror/commands'
import { openSearchPanel } from '@codemirror/search'
import { toCodemirrorSnippet } from './snippets.js'

export const SELECTION_TOKEN = '@selection@'
const COMPLETION = { label: 'snippet' }

export function canAct(view) {
  return !!view && !view.composing
}

export function insertText(view, text) {
  if (!canAct(view) || typeof text !== 'string' || text.length === 0) return false
  const { from, to } = view.state.selection.main
  view.dispatch({
    changes: { from, to, insert: text },
    selection: { anchor: from + text.length },
    scrollIntoView: true,
    annotations: Transaction.userEvent.of('input')
  })
  view.focus()
  return true
}

// 模板语法：#{名称:默认值} 或 #{1:默认值} 为占位符；含 @selection@ 且有选区时包裹选中的文本。
export function insertSnippet(view, template) {
  if (!canAct(view) || typeof template !== 'string' || template.length === 0) return false
  const { from, to } = view.state.selection.main
  if (from !== to && template.includes(SELECTION_TOKEN)) return wrapSelection(view, template, from, to)
  const cleaned = toCodemirrorSnippet(template.split(SELECTION_TOKEN).join(''))
  snippet(cleaned)(view, COMPLETION, from, to)
  view.focus()
  return true
}

// 把选中的文本直接嵌进模板，一次事务完成：撤销时一步恢复原文，多个占位符仍可跳转。
// 选中文本里的花括号需要转义，避免被片段解析器当成占位符。
function wrapSelection(view, template, from, to) {
  const selected = view.state.sliceDoc(from, to).replace(/[{}]/g, (brace) => '\\' + brace)
  const embedded = toCodemirrorSnippet(template.split(SELECTION_TOKEN).join(selected))
  snippet(embedded)(view, COMPLETION, from, to)
  view.focus()
  return true
}

export function snippetStatus(view) {
  if (!view) return { active: false, hasNext: false, hasPrev: false }
  const state = view.state
  const hasNext = hasNextSnippetField(state)
  const hasPrev = hasPrevSnippetField(state)
  return { active: hasNext || hasPrev, hasNext, hasPrev }
}

export const COMMANDS = {
  undo,
  redo,
  indent: indentMore,
  outdent: indentLess,
  search: openSearchPanel,
  nextField: nextSnippetField,
  prevField: prevSnippetField,
  clearSnippet
}

export function runCommand(view, name) {
  if (!canAct(view)) return false
  const command = COMMANDS[name]
  if (!command) return false
  const handled = command(view)
  view.focus()
  return handled !== false
}

// 选中一段源代码并滚动到可见位置（内部逻辑视图的定位）。组合输入进行中不执行。
export function selectRange(view, from, to) {
  if (!canAct(view)) return false
  const length = view.state.doc.length
  const anchor = Math.max(0, Math.min(length, Number(from) || 0))
  const head = Math.max(0, Math.min(length, Number(to) || 0))
  view.dispatch({ selection: { anchor, head }, scrollIntoView: true })
  view.focus()
  return true
}
