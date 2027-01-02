// 事件的条件代码与事件模板：模板由作者定义，点击"生成"后把当前事件的资料填进模板。
// 生成的代码只用于复制或下载，不会写入工程。
<script setup>
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { fillTemplate } from '@/services/world/eventTemplates'
import { downloadText, buildFilename } from '@/services/download'
import { toast } from '@/services/toast'

const props = defineProps({
  modelValue: { type: Array, default: () => [] },
  event: { type: Object, default: null }
})
const emit = defineEmits(['update:modelValue', 'change'])

const { t } = useI18n()
const generated = ref(false)
const output = ref('')
const outputName = ref('')

function write(next) {
  emit('update:modelValue', next)
  emit('change')
}

const update = (index, key, value) => write(props.modelValue.map((item, i) => (i === index ? { ...item, [key]: value } : item)))
const remove = (index) => write(props.modelValue.filter((item, i) => i !== index))
const add = () => write([...props.modelValue, { name: '', code: '' }])

function generate(index) {
  const item = props.modelValue[index]
  if (!item) return
  output.value = fillTemplate(item.code, props.event)
  outputName.value = item.name || 'event'
  generated.value = true
}

async function copy() {
  try {
    await navigator.clipboard.writeText(output.value)
    toast.success(t('world.templates.copied'))
  } catch (e) {
    // 剪贴板不可用时忽略：作者仍可手动选中复制
  }
}

function download() {
  downloadText(buildFilename(outputName.value || 'event', 'txt'), output.value)
}
</script>

<template>
  <section class="mt-4 flex flex-col gap-2">
    <h2 class="font-semibold text-sm">{{ t('world.templates.title') }}</h2>
    <p class="text-xs opacity-70">{{ t('world.templates.hint') }}</p>
    <code class="text-xs break-words">#{name} #{key} #{trigger} #{time} #{location} #{npc} #{effects} #{time:9}</code>
    <div v-for="(item, index) in modelValue" :key="index" class="border border-base-300 rounded p-2 flex flex-col gap-2">
      <div class="flex gap-2 items-center">
        <input :value="item.name" type="text" :placeholder="t('world.templates.name')" :aria-label="t('world.templates.name')" class="input input-bordered input-sm min-h-[44px] flex-1" @input="update(index, 'name', $event.target.value)" />
        <button type="button" class="btn btn-sm btn-ghost min-h-[44px] min-w-[44px]" :aria-label="t('common.delete')" @click="remove(index)">✕</button>
      </div>
      <textarea :value="item.code" rows="3" :placeholder="t('world.templates.code')" :aria-label="t('world.templates.code')" class="textarea textarea-bordered text-sm font-mono" @input="update(index, 'code', $event.target.value)"></textarea>
      <button type="button" class="btn btn-sm min-h-[44px] self-start" @click="generate(index)">{{ t('world.templates.generate') }}</button>
    </div>
    <button type="button" class="btn btn-sm min-h-[44px] self-start" @click="add">{{ t('world.templates.add') }}</button>

    <template v-if="generated">
      <textarea :value="output" readonly rows="6" :aria-label="t('world.templates.output')" class="textarea textarea-bordered font-mono text-xs"></textarea>
      <div class="flex flex-wrap gap-2">
        <button type="button" class="btn btn-sm min-h-[44px]" @click="copy">{{ t('world.templates.copy') }}</button>
        <button type="button" class="btn btn-sm min-h-[44px]" @click="download">{{ t('world.templates.download') }}</button>
      </div>
      <p class="text-xs opacity-70">{{ t('world.templates.notWritten') }}</p>
    </template>
  </section>
</template>