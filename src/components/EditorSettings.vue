// 编辑器设置：显示、默认模式、快捷输入工具栏、组件模板库。修改只影响显示与插入，不改变已有文本。
<script setup>
import { ref, computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useSettings, FONT_FAMILIES, FONT_SIZE, LINE_HEIGHT } from '@/stores/settings'
import { normalizeToolbar } from '@/services/toolbar'
import { downloadText, buildFilename } from '@/services/download'
import { confirm } from '@/composables/confirm'
import { toast } from '@/services/toast'

const { t } = useI18n()
const settings = useSettings()
const fontLabels = { sans: 'settings.fontSans', serif: 'settings.fontSerif', mono: 'settings.fontMono' }

const newButton = ref({ label: '', template: '' })
const newTemplate = ref({ name: '', template: '' })
const editing = ref(null)

const toolbar = computed(() => normalizeToolbar(settings.toolbar))
const itemLabel = (id) => {
  const custom = toolbar.value.custom.find((item) => item.id === id)
  return custom ? custom.label : t('toolbar.' + id)
}
const isVisible = (id) => !toolbar.value.hidden.includes(id)
const applyToolbar = (next) => {
  settings.toolbar = normalizeToolbar(next)
}
const toggleItem = (id, visible) => {
  const next = normalizeToolbar(settings.toolbar)
  next.hidden = visible ? next.hidden.filter((x) => x !== id) : [...next.hidden, id]
  applyToolbar(next)
}
const moveItem = (id, delta) => {
  const next = normalizeToolbar(settings.toolbar)
  const from = next.order.indexOf(id)
  const to = from + delta
  if (from < 0 || to < 0 || to >= next.order.length) return
  const [item] = next.order.splice(from, 1)
  next.order.splice(to, 0, item)
  applyToolbar(next)
}
const addButton = () => {
  const label = newButton.value.label.trim()
  const template = newButton.value.template
  if (!label || !template) return
  const next = normalizeToolbar(settings.toolbar)
  const id = 'custom:' + Date.now().toString(36)
  next.custom.push({ id, label, template })
  next.order.push(id)
  applyToolbar(next)
  newButton.value = { label: '', template: '' }
}
const removeButton = (id) => {
  const next = normalizeToolbar(settings.toolbar)
  next.custom = next.custom.filter((item) => item.id !== id)
  next.order = next.order.filter((x) => x !== id)
  next.hidden = next.hidden.filter((x) => x !== id)
  applyToolbar(next)
}

const addTemplate = () => {
  const name = newTemplate.value.name.trim()
  if (!name || !newTemplate.value.template) return
  settings.addTemplate({ name, template: newTemplate.value.template })
  newTemplate.value = { name: '', template: '' }
}
const startEdit = (item) => {
  editing.value = { id: item.id, name: item.name, template: item.template }
}
const saveEdit = () => {
  if (!editing.value) return
  settings.updateTemplate(editing.value.id, { name: editing.value.name, template: editing.value.template })
  editing.value = null
}
const removeTemplate = async (item) => {
  const ok = await confirm({ title: t('prefs.deleteTemplate'), message: item.name, confirmText: t('common.delete'), cancelText: t('common.cancel'), danger: true })
  if (ok) settings.removeTemplate(item.id)
}
const resetTemplates = async () => {
  const ok = await confirm({ title: t('prefs.resetTemplates'), message: t('prefs.templatesHint'), confirmText: t('prefs.resetTemplates'), cancelText: t('common.cancel'), danger: true })
  if (ok) settings.resetTemplates()
}
const exportTemplates = () => {
  downloadText(buildFilename('tweezel-templates', 'json'), JSON.stringify(settings.templates, null, 2))
}
const importTemplates = (event) => {
  const file = event.target.files && event.target.files[0]
  if (!file) return
  const reader = new FileReader()
  reader.onload = (loaded) => {
    try {
      const count = settings.importTemplates(JSON.parse(String(loaded.target.result)))
      toast.success(t('prefs.importDone', { count }))
    } catch (e) {
      toast.error(t('prefs.importFailed'))
    }
  }
  reader.readAsText(file)
  event.target.value = ''
}
</script>

<template>
  <div class="flex flex-col gap-1">
    <label class="label cursor-pointer min-h-[44px]">
      <span class="label-text">{{ $t('settings.wrapStory') }}</span>
      <input v-model="settings.editor.wrapStory" type="checkbox" class="toggle" />
    </label>
    <label class="label cursor-pointer min-h-[44px]">
      <span class="label-text">{{ $t('settings.wrapJs') }}</span>
      <input v-model="settings.editor.wrapJs" type="checkbox" class="toggle" />
    </label>
    <label class="label cursor-pointer min-h-[44px]">
      <span class="label-text">{{ $t('settings.wrapCss') }}</span>
      <input v-model="settings.editor.wrapCss" type="checkbox" class="toggle" />
    </label>
    <p class="text-xs opacity-70 pb-2">{{ $t('settings.wrapHint') }}</p>

    <label class="form-control">
      <span class="label-text py-1">{{ $t('settings.fontFamily') }}</span>
      <select v-model="settings.editor.fontFamily" class="select select-bordered w-full min-h-[44px]">
        <option v-for="font in FONT_FAMILIES" :key="font" :value="font">{{ $t(fontLabels[font]) }}</option>
      </select>
    </label>

    <label class="form-control">
      <span class="label-text py-1 flex justify-between">
        <span>{{ $t('settings.fontSize') }}</span>
        <span>{{ settings.editor.fontSize }}px</span>
      </span>
      <input v-model.number="settings.editor.fontSize" type="range" class="range" :min="FONT_SIZE.min" :max="FONT_SIZE.max" :step="FONT_SIZE.step" />
    </label>

    <label class="form-control">
      <span class="label-text py-1 flex justify-between">
        <span>{{ $t('settings.lineHeight') }}</span>
        <span>{{ Number(settings.editor.lineHeight).toFixed(1) }}</span>
      </span>
      <input v-model.number="settings.editor.lineHeight" type="range" class="range" :min="LINE_HEIGHT.min" :max="LINE_HEIGHT.max" :step="LINE_HEIGHT.step" />
    </label>

    <label class="label cursor-pointer min-h-[44px]">
      <span class="label-text">{{ $t('settings.lineNumbers') }}</span>
      <input v-model="settings.editor.lineNumbers" type="checkbox" class="toggle" />
    </label>
    <label class="label cursor-pointer min-h-[44px]">
      <span class="label-text">{{ $t('settings.codeDark') }}</span>
      <input v-model="settings.codeDarkTheme" type="checkbox" class="toggle" />
    </label>

    <label class="form-control">
      <span class="label-text py-1">{{ $t('prefs.mode') }}</span>
      <select v-model="settings.editor.mode" class="select select-bordered w-full min-h-[44px]">
        <option value="story">{{ $t('mode.story') }}</option>
        <option value="code">{{ $t('mode.code') }}</option>
      </select>
    </label>
    <p class="text-xs opacity-70 pb-2">{{ $t('mode.hint') }}</p>

    <button class="btn btn-ghost btn-sm self-start mt-1 min-h-[44px]" @click="settings.resetEditor()">
      {{ $t('settings.resetEditor') }}
    </button>

    <div class="divider m-0"></div>
    <h3 class="font-semibold">{{ $t('prefs.toolbar') }}</h3>
    <p class="text-xs opacity-70">{{ $t('prefs.toolbarHint') }}</p>
    <div v-for="(id, index) in toolbar.order" :key="id" class="flex items-center gap-2 min-h-[44px]">
      <input type="checkbox" class="checkbox checkbox-sm" :checked="isVisible(id)" :aria-label="itemLabel(id)" @change="toggleItem(id, $event.target.checked)" />
      <span class="flex-1 text-sm truncate">{{ itemLabel(id) }}</span>
      <button type="button" class="btn btn-ghost btn-sm min-h-[44px] min-w-[44px]" :disabled="index === 0" :aria-label="$t('prefs.moveUp')" @click="moveItem(id, -1)">↑</button>
      <button type="button" class="btn btn-ghost btn-sm min-h-[44px] min-w-[44px]" :disabled="index === toolbar.order.length - 1" :aria-label="$t('prefs.moveDown')" @click="moveItem(id, 1)">↓</button>
      <button v-if="id.startsWith('custom:')" type="button" class="btn btn-ghost btn-sm min-h-[44px] min-w-[44px] text-error" :aria-label="$t('common.delete')" @click="removeButton(id)">✕</button>
    </div>
    <div class="flex flex-col gap-2 pt-2">
      <span class="text-sm font-medium">{{ $t('prefs.customButtons') }}</span>
      <input v-model="newButton.label" type="text" :placeholder="$t('prefs.buttonLabel')" :aria-label="$t('prefs.buttonLabel')" class="input input-bordered input-sm min-h-[44px]" />
      <textarea v-model="newButton.template" rows="2" :placeholder="$t('prefs.buttonTemplate')" :aria-label="$t('prefs.buttonTemplate')" class="textarea textarea-bordered text-sm" />
      <button type="button" class="btn btn-sm self-start min-h-[44px]" @click="addButton">{{ $t('prefs.addButton') }}</button>
    </div>

    <div class="divider m-0"></div>
    <h3 class="font-semibold">{{ $t('prefs.templates') }}</h3>
    <p class="text-xs opacity-70">{{ $t('prefs.templatesHint') }}</p>
    <div v-for="item in settings.templates" :key="item.id" class="flex flex-col gap-1 py-1 border-b border-base-300">
      <template v-if="editing && editing.id === item.id">
        <input v-model="editing.name" type="text" :aria-label="$t('prefs.templateName')" class="input input-bordered input-sm min-h-[44px]" />
        <textarea v-model="editing.template" rows="2" :aria-label="$t('prefs.buttonTemplate')" class="textarea textarea-bordered text-sm" />
        <div class="flex gap-2">
          <button type="button" class="btn btn-primary btn-sm min-h-[44px]" @click="saveEdit">{{ $t('common.confirm') }}</button>
          <button type="button" class="btn btn-ghost btn-sm min-h-[44px]" @click="editing = null">{{ $t('common.cancel') }}</button>
        </div>
      </template>
      <template v-else>
        <div class="flex items-center gap-2">
          <span class="flex-1 text-sm font-medium truncate">{{ item.name }}</span>
          <span v-if="item.example" class="badge badge-warning badge-sm">{{ $t('panel.template.example') }}</span>
        </div>
        <span class="text-xs opacity-60 break-all">{{ item.template }}</span>
        <div class="flex gap-2">
          <button type="button" class="btn btn-ghost btn-sm min-h-[44px]" @click="startEdit(item)">{{ $t('prefs.editTemplate') }}</button>
          <button type="button" class="btn btn-ghost btn-sm min-h-[44px] text-error" @click="removeTemplate(item)">{{ $t('prefs.deleteTemplate') }}</button>
        </div>
      </template>
    </div>
    <div class="flex flex-col gap-2 pt-2">
      <input v-model="newTemplate.name" type="text" :placeholder="$t('prefs.templateName')" :aria-label="$t('prefs.templateName')" class="input input-bordered input-sm min-h-[44px]" />
      <textarea v-model="newTemplate.template" rows="2" :placeholder="$t('prefs.buttonTemplate')" :aria-label="$t('prefs.buttonTemplate')" class="textarea textarea-bordered text-sm" />
      <button type="button" class="btn btn-sm self-start min-h-[44px]" @click="addTemplate">{{ $t('prefs.addTemplate') }}</button>
    </div>
    <div class="flex flex-wrap gap-2 pt-2">
      <button type="button" class="btn btn-ghost btn-sm min-h-[44px]" @click="exportTemplates">{{ $t('prefs.exportTemplates') }}</button>
      <label class="btn btn-ghost btn-sm min-h-[44px]">
        {{ $t('prefs.importTemplates') }}
        <input type="file" class="hidden" accept=".json" @change="importTemplates" />
      </label>
      <button type="button" class="btn btn-ghost btn-sm min-h-[44px]" @click="resetTemplates">{{ $t('prefs.resetTemplates') }}</button>
    </div>
  </div>
</template>