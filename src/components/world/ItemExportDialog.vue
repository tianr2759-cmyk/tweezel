// 物品的数据结构配置与代码生成。
// 只在作者明确点击后生成，结果用于复制或下载；不会写入工程，也不会覆盖作者已有的物品数据库。
<script setup>
import { ref, computed, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { ITEM_FIELDS } from '@/services/world/model'
import { buildItemsJson, buildItemsJavaScript, buildSugarCubeInit, isValidVariableName } from '@/services/world/itemsExport'
import { downloadText, buildFilename } from '@/services/download'
import { toast } from '@/services/toast'

const props = defineProps({
  open: { type: Boolean, default: false },
  config: { type: Object, default: () => ({}) },
  items: { type: Array, default: () => [] }
})
const emit = defineEmits(['update:open', 'update:config', 'change'])

const { t } = useI18n()
const dialog = ref(null)
const kind = ref('')

const settings = computed(() => {
  const config = props.config && typeof props.config === 'object' ? props.config : {}
  const exportRaw = config.export && typeof config.export === 'object' ? config.export : {}
  return {
    attributes: Array.isArray(config.attributes) ? config.attributes : [],
    export: {
      shape: exportRaw.shape === 'array' ? 'array' : 'object',
      fields: Array.isArray(exportRaw.fields) ? exportRaw.fields : ITEM_FIELDS.slice(),
      variable: typeof exportRaw.variable === 'string' ? exportRaw.variable : '$items',
      numeric: exportRaw.numeric === true
    }
  }
})

const variableValid = computed(() => isValidVariableName(settings.value.export.variable))

const output = computed(() => {
  if (kind.value === 'json') return buildItemsJson(props.items, settings.value)
  if (kind.value === 'js') return buildItemsJavaScript(props.items, settings.value)
  if (kind.value === 'sugarcube') return buildSugarCubeInit(props.items, settings.value)
  return ''
})

function write(next) {
  emit('update:config', next)
  emit('change')
}

const updateExport = (patch) => write({ ...props.config, export: { ...settings.value.export, ...patch } })
const updateAttributes = (attributes) => write({ ...props.config, attributes })

function toggleField(field, checked) {
  const current = settings.value.export.fields
  const next = checked ? [...current, field] : current.filter((item) => item !== field)
  updateExport({ fields: ITEM_FIELDS.filter((item) => next.includes(item)) })
}

const updateAttribute = (index, key, value) => updateAttributes(settings.value.attributes.map((item, i) => (i === index ? { ...item, [key]: value } : item)))
const removeAttribute = (index) => updateAttributes(settings.value.attributes.filter((item, i) => i !== index))
const addAttribute = () => updateAttributes([...settings.value.attributes, { key: '', label: '' }])

async function copy() {
  try {
    await navigator.clipboard.writeText(output.value)
    toast.success(t('world.items.copied'))
  } catch (e) {
    // 剪贴板不可用时忽略：作者仍可手动选中复制
  }
}

function download() {
  const extension = kind.value === 'json' ? 'json' : (kind.value === 'js' ? 'js' : 'txt')
  const mime = kind.value === 'json' ? 'application/json;charset=utf-8' : (kind.value === 'js' ? 'text/javascript;charset=utf-8' : 'text/plain;charset=utf-8')
  downloadText(buildFilename('items', extension), output.value, mime)
}

function close() {
  emit('update:open', false)
}

watch(() => props.open, (value) => {
  const element = dialog.value
  if (!element) return
  if (value && !element.open) {
    kind.value = ''
    element.showModal()
  } else if (!value && element.open) {
    element.close()
  }
})
</script>

<template>
  <dialog id="world-item-export" ref="dialog" class="modal modal-bottom sm:modal-middle" @close="close">
    <div class="modal-box flex flex-col gap-3 max-h-[85vh]">
      <h3 class="font-bold text-lg pr-8">{{ t('world.items.configTitle') }}</h3>

      <div class="flex-1 min-h-0 overflow-auto flex flex-col gap-3">
        <section class="flex flex-col gap-2">
          <h4 class="font-semibold text-sm">{{ t('world.items.structure') }}</h4>
          <label class="form-control">
            <span class="label-text text-xs py-1">{{ t('world.items.shape') }}</span>
            <select :value="settings.export.shape" :aria-label="t('world.items.shape')" class="select select-bordered min-h-[44px]" @change="updateExport({ shape: $event.target.value })">
              <option value="object">{{ t('world.items.shapeObject') }}</option>
              <option value="array">{{ t('world.items.shapeArray') }}</option>
            </select>
          </label>
          <label class="form-control">
            <span class="label-text text-xs py-1">{{ t('world.items.variable') }}</span>
            <input :value="settings.export.variable" type="text" :aria-label="t('world.items.variable')" class="input input-bordered min-h-[44px]" @input="updateExport({ variable: $event.target.value })" />
          </label>
          <p v-if="!variableValid" class="text-xs text-warning">{{ t('world.items.variableInvalid') }}</p>
          <div class="flex flex-col gap-1">
            <span class="label-text text-xs">{{ t('world.items.fields') }}</span>
            <label v-for="field in ITEM_FIELDS" :key="field" class="flex items-center gap-3 min-h-[40px] cursor-pointer">
              <input type="checkbox" class="checkbox checkbox-sm" :checked="settings.export.fields.includes(field)" @change="toggleField(field, $event.target.checked)" />
              <span class="text-sm">{{ t('world.items.field.' + field) }}</span>
            </label>
          </div>
          <label class="flex items-center gap-3 min-h-[44px] cursor-pointer">
            <input type="checkbox" class="checkbox" :checked="settings.export.numeric" @change="updateExport({ numeric: $event.target.checked })" />
            <span class="text-sm">{{ t('world.items.numeric') }}</span>
          </label>
        </section>

        <section class="flex flex-col gap-2">
          <h4 class="font-semibold text-sm">{{ t('world.items.attributes') }}</h4>
          <p class="text-xs opacity-70">{{ t('world.items.attributesHint') }}</p>
          <div v-for="(attribute, index) in settings.attributes" :key="index" class="flex gap-2 items-start">
            <input :value="attribute.key" type="text" :placeholder="t('world.items.attributeKey')" :aria-label="t('world.items.attributeKey')" class="input input-bordered input-sm min-h-[44px] w-2/5" @input="updateAttribute(index, 'key', $event.target.value)" />
            <input :value="attribute.label" type="text" :placeholder="t('world.items.attributeLabel')" :aria-label="t('world.items.attributeLabel')" class="input input-bordered input-sm min-h-[44px] flex-1" @input="updateAttribute(index, 'label', $event.target.value)" />
            <button type="button" class="btn btn-sm btn-ghost min-h-[44px] min-w-[44px]" :aria-label="t('common.delete')" @click="removeAttribute(index)">✕</button>
          </div>
          <button type="button" class="btn btn-sm min-h-[44px] self-start" @click="addAttribute">{{ t('world.items.addAttribute') }}</button>
        </section>

        <section class="flex flex-col gap-2">
          <h4 class="font-semibold text-sm">{{ t('world.items.generate') }}</h4>
          <div class="flex flex-wrap gap-2">
            <button type="button" class="btn btn-sm min-h-[44px]" @click="kind = 'json'">{{ t('world.items.kindJson') }}</button>
            <button type="button" class="btn btn-sm min-h-[44px]" @click="kind = 'js'">{{ t('world.items.kindJs') }}</button>
            <button type="button" class="btn btn-sm min-h-[44px]" @click="kind = 'sugarcube'">{{ t('world.items.kindSugarCube') }}</button>
          </div>
          <template v-if="kind">
            <textarea :value="output" readonly rows="8" class="textarea textarea-bordered font-mono text-xs" :aria-label="t('world.items.output')"></textarea>
            <div class="flex flex-wrap gap-2">
              <button type="button" class="btn btn-sm min-h-[44px]" @click="copy">{{ t('world.items.copy') }}</button>
              <button type="button" class="btn btn-sm min-h-[44px]" @click="download">{{ t('world.items.download') }}</button>
            </div>
          </template>
          <p class="text-xs opacity-70">{{ t('world.items.notWritten') }}</p>
        </section>
      </div>

      <div class="modal-action mt-0">
        <button type="button" class="btn btn-sm btn-primary min-h-[44px]" @click="close">{{ t('world.picker.done') }}</button>
      </div>
    </div>
  </dialog>
</template>
  