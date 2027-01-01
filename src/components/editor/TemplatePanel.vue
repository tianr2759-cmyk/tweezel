// 组件模板：选择模板，填写参数，生成代码并插入。示例模板的宏名只是占位示例。
<script setup>
import { ref, computed, reactive } from 'vue'
import { useI18n } from 'vue-i18n'
import { compact } from '@/services/text'
import { parseTemplateFields, fillTemplate, firstMacroName } from '@/services/snippets'
import { inspectMacroDefinition } from '@/services/checkGenerator'
import QuickPanel from './QuickPanel.vue'

const props = defineProps({
  templates: { type: Array, default: () => [] },
  script: { type: String, default: '' }
})
const emit = defineEmits(['close', 'insert'])
const { locale } = useI18n()

const search = ref('')
const selected = ref(null)
const values = reactive({})

const name = (item) => (locale.value === 'en' && item.nameEn ? item.nameEn : item.name)
const filtered = computed(() => {
  const query = compact(search.value)
  return query ? props.templates.filter((item) => compact(name(item)).includes(query) || compact(item.template).includes(query)) : props.templates
})
const fields = computed(() => (selected.value ? parseTemplateFields(selected.value.template) : []))
const macroName = computed(() => (selected.value ? firstMacroName(selected.value.template) : ''))
const macroInfo = computed(() => (selected.value ? inspectMacroDefinition(props.script, macroName.value) : null))

const pick = (item) => {
  selected.value = item
  for (const key of Object.keys(values)) delete values[key]
  for (const field of parseTemplateFields(item.template)) values[field.name] = field.default
}

const insert = () => {
  if (!selected.value) return
  const filled = fillTemplate(selected.value.template, values)
  emit('insert', filled.text, 'snippet')
  emit('close')
}
</script>

<template>
  <QuickPanel :title="$t('panel.template.title')" @close="emit('close')">
    <div v-if="selected" class="flex flex-col gap-2">
      <button type="button" class="btn btn-ghost btn-sm self-start min-h-[44px]" @click="selected = null">{{ $t('panel.template.back') }}</button>
      <div class="flex items-center gap-2">
        <span class="font-semibold">{{ name(selected) }}</span>
        <span v-if="selected.example" class="badge badge-warning badge-sm">{{ $t('panel.template.example') }}</span>
      </div>
      <div class="text-xs bg-base-200 p-2 rounded-box break-all">{{ selected.template }}</div>
      <p v-if="macroInfo" class="text-xs" :class="macroInfo.defined ? 'text-success' : 'text-warning'">
        {{ macroInfo.defined ? $t('check.defined', { macro: macroName }) : $t('check.notDefined', { macro: macroName }) }}
      </p>
      <p v-if="fields.length === 0" class="text-sm opacity-70">{{ $t('panel.template.noFields') }}</p>
      <label v-for="field in fields" :key="field.name" class="form-control">
        <span class="label-text text-xs py-1">{{ field.name }}</span>
        <input v-model="values[field.name]" type="text" class="input input-bordered input-sm min-h-[44px]" />
      </label>
      <button type="button" class="btn btn-primary min-h-[44px]" @click="insert">{{ $t('panel.template.insert') }}</button>
    </div>
    <div v-else class="flex flex-col gap-2">
      <input v-model="search" type="text" :placeholder="$t('panel.template.search')" :aria-label="$t('panel.template.search')" class="input input-bordered input-sm w-full min-h-[44px]" />
      <p v-if="filtered.length === 0" class="text-sm opacity-70">{{ $t('panel.template.empty') }}</p>
      <button v-for="item in filtered" :key="item.id" type="button" class="btn btn-ghost btn-sm justify-start min-h-[44px] h-auto py-1 flex-col gap-0 items-start" @click="pick(item)">
        <span class="flex items-center gap-2">
          <span>{{ name(item) }}</span>
          <span v-if="item.example" class="badge badge-warning badge-sm">{{ $t('panel.template.example') }}</span>
        </span>
        <span class="text-xs opacity-60 break-all">{{ item.template }}</span>
      </button>
    </div>
  </QuickPanel>
</template>