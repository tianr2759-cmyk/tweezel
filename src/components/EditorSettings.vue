// 编辑器显示设置。修改只影响显示，不改变文本内容。
<script setup>
import { useSettings, FONT_FAMILIES, FONT_SIZE, LINE_HEIGHT } from '@/stores/settings'

const settings = useSettings()
const fontLabels = { sans: 'settings.fontSans', serif: 'settings.fontSerif', mono: 'settings.fontMono' }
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

    <button class="btn btn-ghost btn-sm self-start mt-2 min-h-[40px]" @click="settings.resetEditor()">
      {{ $t('settings.resetEditor') }}
    </button>
  </div>
</template>
