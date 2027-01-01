// 段落编辑器：段落名称、正文（CodeMirror）、标签与显示设置。
<script setup>
import { ref, computed, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { storyData } from '@/stores/story'
import { session } from '@/services/session'
import { toast } from '@/services/toast'
import AppNavbar from '@/components/AppNavbar.vue'
import CodeEditor from '@/components/CodeEditor.vue'
import EditorSettings from '@/components/EditorSettings.vue'

const { t } = useI18n()
const story = storyData()
const route = useRoute()
const modalTab = ref('tags')
const touch = () => session.touch && session.touch()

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
  const exists = project.value.passage.some((p) => p !== passage.value && p.name === name)
  if (exists) {
    toast.error(t('editor.nameInvalid'))
    return
  }
  passage.value.name = name
  nameInput.value = name
  touch()
  toast.success(t('editor.renamed'))
}

const openModal = (id) => {
  const element = document.getElementById(id)
  if (element && !element.open) element.showModal()
}
</script>

<template>
  <div class="flex flex-col h-full min-h-0">
    <AppNavbar :title="$t('editor.title')">
      <template #actions>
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
        <CodeEditor v-model="passage.data" kind="story" :placeholder="$t('editor.codePlaceholder')" @update:model-value="touch" />
      </div>
    </template>

    <div v-else class="flex-1 flex items-center justify-center p-4">
      <button class="btn min-h-[44px]" @click="$router.back()">{{ $t('common.back') }}</button>
    </div>

    <dialog id="additional-modal" class="modal modal-bottom sm:modal-middle">
      <div class="modal-box p-4">
        <form method="dialog">
          <button class="btn btn-circle btn-ghost absolute right-2 top-2 min-h-[44px] min-w-[44px]" :aria-label="$t('common.close')">✕</button>
        </form>
        <div class="tabs tabs-boxed mb-3 mr-8">
          <button class="tab grow min-h-[44px]" :class="{ 'tab-active': modalTab === 'tags' }" @click="modalTab = 'tags'">{{ $t('editor.tags') }}</button>
          <button class="tab grow min-h-[44px]" :class="{ 'tab-active': modalTab === 'display' }" @click="modalTab = 'display'">{{ $t('editor.display') }}</button>
        </div>
        <div v-if="modalTab === 'tags'">
          <p class="py-1 text-sm">{{ $t('editor.tagsHint') }}</p>
          <input v-if="passage" v-model="passage.tags" type="text" class="input input-bordered w-full min-h-[44px]" @input="touch" />
        </div>
        <EditorSettings v-else />
      </div>
    </dialog>
  </div>
</template>
