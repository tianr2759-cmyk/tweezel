// 段落编辑器：段落名称、正文（剧情模式 / 代码模式）、标签与显示设置、快捷输入工具栏与面板。
<script setup>
import { ref, computed, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { storyData } from '@/stores/story'
import { useSettings } from '@/stores/settings'
import { session } from '@/services/session'
import { toast } from '@/services/toast'
import { insertText, insertSnippet, runCommand, canAct, selectRange } from '@/services/editorActions'
import LogicView from '@/components/editor/LogicView.vue'
import AppNavbar from '@/components/AppNavbar.vue'
import CodeEditor from '@/components/CodeEditor.vue'
import EditorSettings from '@/components/EditorSettings.vue'
import EditorToolbar from '@/components/editor/EditorToolbar.vue'
import LinkPanel from '@/components/editor/LinkPanel.vue'
import VariablePanel from '@/components/editor/VariablePanel.vue'
import ConditionPanel from '@/components/editor/ConditionPanel.vue'
import MacroPanel from '@/components/editor/MacroPanel.vue'
import TemplatePanel from '@/components/editor/TemplatePanel.vue'
import CheckPanel from '@/components/editor/CheckPanel.vue'
import RenameDialog from '@/components/passage/RenameDialog.vue'
import { planRename, applyRename } from '@/services/passageLinks'

const { t } = useI18n()
const story = storyData()
const settings = useSettings()
const route = useRoute()
const editorRef = ref(null)
const activePanel = ref('')
const snippet = ref({ active: false, hasNext: false, hasPrev: false })
const modalTab = ref('tags')
const renameOpen = ref(false)

const project = computed(() => story.story.find((item) => item.ifid === route.params.id) || null)
const passage = computed(() => (project.value ? project.value.passage.find((p) => p.pid === route.params.pid) || null : null))

const nameInput = ref(passage.value ? passage.value.name : '')
watch(
  () => (passage.value ? passage.value.pid : null),
  () => {
    nameInput.value = passage.value ? passage.value.name : ''
  }
)
const nameChanged = computed(() => !!passage.value && nameInput.value !== passage.value.name)

const touch = () => {
  if (session.touch) session.touch()
}

function setName() {
  if (!passage.value) return
  const name = nameInput.value.trim()
  if (name.length === 0) {
    nameInput.value = passage.value.name
    toast.error(t('editor.nameInvalid'))
    return
  }
  if (name === passage.value.name) {
    nameInput.value = name
    return
  }
  const plan = planRename(project.value, passage.value.pid, name)
  if (!plan.ok) {
    toast.error(t('editor.nameInvalid'))
    return
  }
  // 有静态链接指向旧名称时先给出预览，由作者决定是否更新
  if (plan.changes.length > 0) {
    renameOpen.value = true
    return
  }
  applyRename(project.value, passage.value.pid, name, { updateLinks: false })
  nameInput.value = name
  touch()
  toast.success(t('editor.renamed'))
}

function onRename(payload) {
  if (!passage.value) return
  const result = applyRename(project.value, passage.value.pid, payload.name, { updateLinks: payload.updateLinks })
  if (!result.ok) return
  nameInput.value = result.name
  touch()
  toast.success(result.updated > 0 ? t('passage.renamedUpdated', { count: result.updated }) : t('editor.renamed'))
}

const getView = () => (editorRef.value ? editorRef.value.view : null)

// 组合输入进行中不执行任何动作
const ready = () => {
  if (canAct(getView())) return true
  toast.warning(t('toolbar.composing'))
  return false
}

function onAction(item) {
  if (item.kind === 'panel') {
    activePanel.value = activePanel.value === item.id ? '' : item.id
    return
  }
  if (!ready()) return
  if (item.kind === 'snippet') {
    insertSnippet(getView(), item.template)
    return
  }
  runCommand(getView(), item.id)
}

function onInsert(payload, kind) {
  if (!ready()) return
  if (kind === 'snippet') insertSnippet(getView(), payload)
  else insertText(getView(), payload)
}

const toggleMode = () => {
  settings.editor.mode = settings.editor.mode === 'code' ? 'story' : 'code'
}

const openModal = (id) => {
  const element = document.getElementById(id)
  if (element && !element.open) element.showModal()
}
const closeModal = (id) => {
  const element = document.getElementById(id)
  if (element && element.open) element.close()
}

const openLogic = () => {
  modalTab.value = 'logic'
  openModal('additional-modal')
}

// 逻辑视图里点击某一行：选中对应的源代码并关闭弹窗
function onLocate(payload) {
  const view = getView()
  if (!view || !payload) return
  // 先关弹窗再选中，避免关闭弹窗时焦点被收回到按钮上
  closeModal('additional-modal')
  selectRange(view, payload.from, payload.to)
}

// 从全局搜索跳转过来时，选中对应的源代码位置
function onEditorReady() {
  const raw = route.query.sel
  if (typeof raw !== 'string') return
  const match = /^(\d+)-(\d+)$/.exec(raw)
  if (!match) return
  selectRange(getView(), Number(match[1]), Number(match[2]))
}
</script>

<template>
  <div class="flex flex-col h-full min-h-0">
    <AppNavbar :title="$t('editor.title')">
      <template #actions>
        <button tabindex="0" class="btn btn-ghost btn-square" :aria-label="$t('logic.title')" :title="$t('logic.title')" @click="openLogic">
          <svg class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke-width="1.5" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" d="M4 6h4m4 0h8M4 12h4m4 0h8M4 18h4m4 0h8M8 6v12" /></svg>
        </button>
        <button type="button" class="btn btn-ghost btn-sm min-h-[44px] px-2" :aria-label="$t('mode.hint')" :title="$t('mode.hint')" @click="toggleMode">
          {{ settings.editor.mode === 'code' ? $t('mode.story') : $t('mode.code') }}
        </button>
        <button tabindex="0" class="btn btn-ghost btn-square" :aria-label="$t('editor.tags')" @click="openModal('additional-modal')">
          <svg class="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
            <path fill-rule="evenodd" d="M11.49 3.17c-.38-1.56-2.6-1.56-2.98 0a1.532 1.532 0 01-2.286.948c-1.372-.836-2.942.734-2.106 2.106.54.886.061 2.042-.947 2.287-1.561.379-1.561 2.6 0 2.978a1.532 1.532 0 01.947 2.287c-.836 1.372.734 2.942 2.106 2.106a1.532 1.532 0 012.287.947c.379 1.561 2.6 1.561 2.978 0a1.533 1.533 0 012.287-.947c1.372.836 2.942-.734 2.106-2.106a1.533 1.533 0 01.947-2.287c1.561-.379 1.561-2.6 0-2.978a1.532 1.532 0 01-.947-2.287c.836-1.372-.734-2.942-2.106-2.106a1.532 1.532 0 01-2.287-.947zM10 13a3 3 0 100-6 3 3 0 000 6z" clip-rule="evenodd" />
          </svg>
        </button>
      </template>
    </AppNavbar>

    <template v-if="passage">
      <div class="px-2 pt-2 shrink-0">
        <label class="join w-full">
          <input
            v-model="nameInput"
            type="text"
            :placeholder="$t('editor.namePlaceholder')"
            :aria-label="$t('editor.name')"
            class="input input-bordered input-sm join-item grow min-h-[44px]"
            @keydown.enter="!$event.isComposing && setName()"
          />
          <button
            class="btn btn-sm join-item min-h-[44px]"
            :class="nameChanged ? 'btn-primary' : 'invisible'"
            :aria-label="$t('editor.saveName')"
            @click="setName"
          >
            {{ $t('editor.set') }}
          </button>
        </label>
      </div>
      <div class="flex-1 min-h-0 p-2">
        <CodeEditor
          ref="editorRef"
          v-model="passage.data"
          kind="story"
          :mode="settings.editor.mode"
          :placeholder="$t('editor.codePlaceholder')"
          @update:model-value="touch"
          @ready="onEditorReady"
          @snippet="snippet = $event"
        />
      </div>

      <LinkPanel v-if="activePanel === 'link'" :passages="project.passage" @insert="onInsert" @close="activePanel = ''" />
      <VariablePanel v-else-if="activePanel === 'variable'" :story="project" @insert="onInsert" @close="activePanel = ''" />
      <ConditionPanel v-else-if="activePanel === 'condition'" @insert="onInsert" @close="activePanel = ''" />
      <MacroPanel v-else-if="activePanel === 'macro'" @insert="onInsert" @close="activePanel = ''" />
      <TemplatePanel v-else-if="activePanel === 'template'" :templates="settings.templates" :script="project.userScript" @insert="onInsert" @close="activePanel = ''" />
      <CheckPanel v-else-if="activePanel === 'check'" :project="project" @insert="onInsert" @close="activePanel = ''" />
      <EditorToolbar :active="activePanel" :snippet="snippet" @action="onAction" />
    </template>

    <div v-else class="flex-1 flex items-center justify-center p-4">
      <button class="btn min-h-[44px]" @click="$router.back()">{{ $t('common.back') }}</button>
    </div>

    <RenameDialog v-model:open="renameOpen" :story="project" :pid="passage ? passage.pid : ''" :proposed-name="nameInput" @confirm="onRename" />

    <dialog id="additional-modal" class="modal modal-bottom sm:modal-middle">
      <div class="modal-box p-4">
        <form method="dialog">
          <button class="btn btn-circle btn-ghost absolute right-2 top-2 min-h-[44px] min-w-[44px]" :aria-label="$t('common.close')">✕</button>
        </form>
        <div class="tabs tabs-boxed mb-3 mr-8">
          <button class="tab grow min-h-[44px]" :class="{ 'tab-active': modalTab === 'tags' }" @click="modalTab = 'tags'">{{ $t('editor.tags') }}</button>
          <button class="tab grow min-h-[44px]" :class="{ 'tab-active': modalTab === 'display' }" @click="modalTab = 'display'">{{ $t('editor.display') }}</button>
          <button class="tab grow min-h-[44px]" :class="{ 'tab-active': modalTab === 'logic' }" @click="modalTab = 'logic'">{{ $t('logic.tab') }}</button>
        </div>
        <div v-if="modalTab === 'tags'">
          <p class="py-1 text-sm">{{ $t('editor.tagsHint') }}</p>
          <input v-if="passage" v-model="passage.tags" type="text" class="input input-bordered w-full min-h-[44px]" @input="touch" />
        </div>
        <div v-else-if="modalTab === 'logic'">
          <LogicView v-if="passage" :text="passage.data" @locate="onLocate" />
        </div>
        <EditorSettings v-else />
      </div>
    </dialog>
  </div>
</template>