// 段落列表：搜索、排序、新建、删除、断链检测、图片管理，以及运行与导出入口。
<script setup>
import { ref, computed } from 'vue'
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import draggable from 'vuedraggable'
import Compressor from 'compressorjs'
import { storyData } from '@/stores/story'
import { useSettings } from '@/stores/settings'
import { nextPid, nextImageId } from '@/services/storyModel'
import { ensureWorld, removePassageRefs } from '@/services/world/model'
import { analyzePassageLinks } from '@/services/linkAnalysis'
import { compact } from '@/services/text'
import { confirm } from '@/composables/confirm'
import { session } from '@/services/session'
import { toast } from '@/services/toast'
import AppNavbar from '@/components/AppNavbar.vue'

const { t } = useI18n()
const story = storyData()
const settings = useSettings()
const route = useRoute()

const passageName = ref('')
const search = ref('')
const isDeleteImage = ref(false)
const addImageButton = ref(null)
const touch = () => session.touch && session.touch()

const project = computed(() => story.story.find((item) => item.ifid === route.params.id) || null)
const passageList = computed(() => (project.value ? project.value.passage : []))
const imageList = computed(() => (project.value && project.value.imageList ? project.value.imageList : []))

const filteredPassage = computed(() => {
  if (search.value === '') return passageList.value
  const query = compact(search.value)
  return passageList.value.filter((p) => compact(p.name).includes(query) || (p.tags && compact(p.tags).includes(query)))
})

// 断链检测是只读分析，结果不写入工程数据。
const links = computed(() => (settings.detectErrPassage && project.value ? analyzePassageLinks(project.value) : null))
const brokenTotal = computed(() => (links.value ? links.value.brokenPassages.length : 0))
const brokenList = computed(() => {
  if (!links.value) return []
  return passageList.value
    .filter((p) => links.value.byPid.get(String(p.pid)).broken.length > 0)
    .slice(0, 20)
    .map((p) => ({ name: p.name, paths: links.value.byPid.get(String(p.pid)).broken.join(', ') }))
})
const isBroken = (pid) => !!links.value && links.value.byPid.get(String(pid)).broken.length > 0

const openModal = (id) => {
  const element = document.getElementById(id)
  if (element && !element.open) element.showModal()
}
const closeModal = (id) => {
  const element = document.getElementById(id)
  if (element && element.open) element.close()
}

function addPassage() {
  if (!project.value) return
  const name = passageName.value.trim()
  if (name.length < 1) {
    toast.error(t('story.nameRequired'))
    return
  }
  if (passageList.value.some((p) => p.name === name)) {
    passageName.value = ''
    toast.error(t('story.nameExists'))
    return
  }
  project.value.passage.push({ name, pid: nextPid(passageList.value), tags: '', data: t('story.newPassageText') })
  touch()
  passageName.value = ''
  closeModal('create-modal')
}

async function deletePassage(pid) {
  if (!project.value) return
  const target = passageList.value.find((p) => p.pid === pid)
  if (!target) return
  const ok = await confirm({
    title: t('common.delete'),
    message: t('story.deleteConfirm', { name: target.name }),
    confirmText: t('common.delete'),
    cancelText: t('common.cancel'),
    danger: true
  })
  if (!ok) return
  project.value.passage = passageList.value.filter((p) => p.pid !== pid)
  // 段落删除后，清理世界资料里指向它的关联（段落编号不会再出现）。
  removePassageRefs(ensureWorld(project.value), pid)
  touch()
}

function addImageData(event) {
  const file = event.target.files[0]
  if (!file || !project.value) return
  new Compressor(file, {
    quality: 0.6,
    convertSize: 0,
    success(result) {
      const reader = new FileReader()
      reader.onload = (loaded) => {
        const current = project.value
        if (!current) return
        if (!Array.isArray(current.imageList)) current.imageList = []
        current.imageList.push({ name: 'image-name-' + nextImageId(current.imageList), src: loaded.target.result, id: nextImageId(current.imageList) })
        if (addImageButton.value) addImageButton.value.value = null
        touch()
      }
      reader.readAsDataURL(result)
    },
    error() {
      toast.error(t('settings.importReadFailed'))
    }
  })
}

async function deleteImage(id) {
  if (!project.value) return
  const target = imageList.value.find((image) => image.id === id)
  if (!target) return
  const ok = await confirm({
    title: t('common.delete'),
    message: t('story.imageDeleteConfirm', { name: target.name }),
    confirmText: t('common.delete'),
    cancelText: t('common.cancel'),
    danger: true
  })
  if (!ok) return
  project.value.imageList = imageList.value.filter((image) => image.id !== id)
  touch()
}
</script>

<template>
  <div class="relative flex flex-col h-full min-h-0">
    <AppNavbar :title="project ? project.title : $t('common.back')">
      <template #actions>
        <router-link v-if="project" :to="`/story/${project.ifid}/passages`">
          <button tabindex="0" class="btn btn-ghost btn-square" :aria-label="$t('passage.manage')" :title="$t('passage.manage')">
            <svg class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke-width="1.5" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" d="M3.75 6.75h16.5M3.75 12h16.5m-16.5 5.25H12" /></svg>
          </button>
        </router-link>
        <router-link v-if="project" :to="`/story/${project.ifid}/world`">
          <button tabindex="0" class="btn btn-ghost btn-square" :aria-label="$t('world.title')" :title="$t('world.title')">
            <svg class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke-width="1.5" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" d="M12 21a9 9 0 100-18 9 9 0 000 18zm0 0a14.5 14.5 0 000-18m0 18a14.5 14.5 0 010-18M3.6 9h16.8M3.6 15h16.8" /></svg>
          </button>
        </router-link>
        <router-link v-if="project" :to="`/story/${project.ifid}/global`">
          <button tabindex="0" class="btn btn-ghost btn-square" :aria-label="$t('global.title')">
            <svg class="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
              <path fill-rule="evenodd" d="M11.49 3.17c-.38-1.56-2.6-1.56-2.98 0a1.532 1.532 0 01-2.286.948c-1.372-.836-2.942.734-2.106 2.106.54.886.061 2.042-.947 2.287-1.561.379-1.561 2.6 0 2.978a1.532 1.532 0 01.947 2.287c-.836 1.372.734 2.942 2.106 2.106a1.532 1.532 0 012.287.947c.379 1.561 2.6 1.561 2.978 0a1.533 1.533 0 012.287-.947c1.372.836 2.942-.734 2.106-2.106a1.533 1.533 0 01.947-2.287c1.561-.379 1.561-2.6 0-2.978a1.532 1.532 0 01-.947-2.287c.836-1.372-.734-2.942-2.106-2.106a1.532 1.532 0 01-2.287-.947zM10 13a3 3 0 100-6 3 3 0 000 6z" clip-rule="evenodd" />
            </svg>
          </button>
        </router-link>
      </template>
    </AppNavbar>

    <template v-if="project">
      <div class="p-2 shrink-0">
        <label class="join w-full">
          <input v-model="search" type="text" :placeholder="$t('story.search')" :aria-label="$t('story.search')" class="input input-bordered join-item grow min-h-[44px]" />
          <span class="cursor-pointer join-item btn min-h-[44px] px-3" @click="search = ''">
            <svg v-if="search.length > 0" class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke-width="1.5" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12" /></svg>
            <svg v-else class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke-width="1.5" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" /></svg>
          </span>
        </label>
      </div>

      <div v-if="brokenTotal > 0" class="px-2 pb-2 shrink-0">
        <div class="alert alert-error items-start flex flex-col gap-1 text-sm">
          <div class="flex flex-row gap-2 items-center">
            <svg xmlns="http://www.w3.org/2000/svg" class="stroke-current shrink-0 h-5 w-5" fill="none" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2m7-2a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
            <span>{{ $t('story.brokenTitle') }}</span>
          </div>
          <div v-for="item in brokenList" :key="item.name" class="break-words">{{ $t('story.brokenIn', { name: item.name, paths: item.paths }) }}</div>
          <div v-if="brokenTotal > brokenList.length" class="opacity-80">{{ $t('story.brokenCount', { count: brokenTotal }) }}</div>
        </div>
      </div>

      <div class="flex-1 min-h-0 overflow-auto px-2 pb-28">
        <template v-if="filteredPassage.length > 0">
          <draggable :list="filteredPassage" handle=".handle" item-key="pid" @change="touch">
            <template #item="{ element }">
              <div :class="[isBroken(element.pid) ? 'bg-error text-error-content' : 'hover:bg-black/20', 'relative flex items-center']">
                <div v-if="search.length == 0" class="handle absolute left-1 cursor-move p-2">
                  <svg class="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                    <path fill-rule="evenodd" d="M3 5a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zM3 10a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zM3 15a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1z" clip-rule="evenodd" />
                  </svg>
                </div>
                <div class="absolute right-0">
                  <div class="dropdown dropdown-bottom dropdown-end">
                    <div tabindex="0" role="button" class="btn btn-ghost btn-square min-h-[44px] min-w-[44px]" :aria-label="$t('common.more')">
                      <svg fill="none" viewBox="0 0 24 24" class="inline-block w-5 h-5 stroke-current"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 12h.01M12 12h.01M19 12h.01M6 12a1 1 0 11-2 0 1 1 0 012 0zm7 0a1 1 0 11-2 0 1 1 0 012 0zm7 0a1 1 0 11-2 0 1 1 0 012 0z"></path></svg>
                    </div>
                    <ul class="dropdown-content z-[1] menu p-2 bg-base-100 text-base-content rounded-box shadow-xl">
                      <li>
                        <button class="bg-error text-error-content min-h-[44px]" @click="deletePassage(element.pid)">{{ $t('common.delete') }}</button>
                      </li>
                    </ul>
                  </div>
                </div>
                <router-link :to="`/story/${project.ifid}/edit/${element.pid}`" class="py-4 w-full px-14 truncate min-h-[48px]">
                  {{ element.name }} <i>{{ element.tags && element.tags.length > 0 ? `[${element.tags}]` : '' }}</i>
                </router-link>
              </div>
            </template>
          </draggable>
        </template>
      </div>

      <div class="tw-fab-row">
        <router-link :to="`/story/${project.ifid}/play`">
          <button class="btn btn-primary btn-circle min-h-[48px] min-w-[48px] shadow-lg" :aria-label="$t('story.export')" :title="$t('story.export')" @click="story.playState = 'export'">
            <svg fill="none" viewBox="0 0 24 24" stroke-width="1.5" stroke="currentColor" class="w-6 h-6">
              <path stroke-linecap="round" stroke-linejoin="round" d="M9 13.5l3 3m0 0l3-3m-3 3v-6m1.06-4.19l-2.12-2.12a1.5 1.5 0 00-1.061-.44H4.5A2.25 2.25 0 002.25 6v12a2.25 2.25 0 002.25 2.25h15A2.25 2.25 0 0021.75 18V9a2.25 2.25 0 00-2.25-2.25h-5.379a1.5 1.5 0 01-1.06-.44z" />
            </svg>
          </button>
        </router-link>
        <router-link :to="`/story/${project.ifid}/play`">
          <button class="btn btn-primary btn-circle min-h-[48px] min-w-[48px] shadow-lg" :aria-label="$t('story.play')" :title="$t('story.play')" @click="story.playState = 'play'">
            <svg class="h-6 w-6" viewBox="0 0 20 20" fill="currentColor">
              <path fill-rule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM9.555 7.168A1 1 0 008 8v4a1 1 0 001.555.832l3-2a1 1 0 000-1.664l-3-2z" clip-rule="evenodd" />
            </svg>
          </button>
        </router-link>
        <button class="btn btn-primary btn-circle min-h-[48px] min-w-[48px] shadow-lg" :aria-label="$t('story.images')" :title="$t('story.images')" @click="openModal('image-modal')">
          <svg fill="none" viewBox="0 0 24 24" stroke-width="1.5" stroke="currentColor" class="w-6 h-6">
            <path stroke-linecap="round" stroke-linejoin="round" d="M2.25 15.75l5.159-5.159a2.25 2.25 0 013.182 0l5.159 5.159m-1.5-1.5l1.409-1.409a2.25 2.25 0 013.182 0l2.909 2.909m-18 3.75h16.5a1.5 1.5 0 001.5-1.5V6a1.5 1.5 0 00-1.5-1.5H3.75A2.25 2.25 0 002.25 6v12a2.25 2.25 0 002.25 1.5zm10.5-11.25h.008v.008h-.008V8.25zm.375 0a.375.375 0 01.75 0v.375a.375.375 0 01-.75 0V8.25z" />
          </svg>
        </button>
        <button class="btn btn-primary btn-circle min-h-[56px] min-w-[56px] shadow-lg" :aria-label="$t('story.addPassageShort')" @click="openModal('create-modal')">
          <svg fill="none" viewBox="0 0 24 24" stroke-width="1.5" stroke="currentColor" class="w-6 h-6">
            <path stroke-linecap="round" stroke-linejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
          </svg>
        </button>
      </div>

      <dialog id="create-modal" class="modal modal-bottom sm:modal-middle">
        <div class="modal-box">
          <form method="dialog">
            <button class="btn btn-circle btn-ghost absolute right-2 top-2 min-h-[44px] min-w-[44px]" :aria-label="$t('common.close')">✕</button>
          </form>
          <h3 class="font-bold text-lg mb-4 pr-8">{{ $t('story.addPassage') }}</h3>
          <input v-model="passageName" type="text" :placeholder="$t('story.passageName')" class="input input-bordered w-full min-h-[44px]" @keydown.enter="!$event.isComposing && addPassage()" />
          <div class="modal-action">
            <button class="btn btn-success min-h-[44px]" @click="addPassage()">{{ $t('story.add') }}</button>
          </div>
        </div>
      </dialog>

      <dialog id="image-modal" class="modal modal-bottom sm:modal-middle">
        <div class="modal-box p-0 relative">
          <form method="dialog">
            <button class="btn btn-circle btn-ghost absolute right-2 top-2 min-h-[44px] min-w-[44px] z-10" :aria-label="$t('common.close')">✕</button>
          </form>
          <div class="p-4">
            <h3 class="font-bold text-lg mb-4 pr-8">{{ $t('story.images') }}</h3>
            <div class="flex flex-col gap-2">
              <template v-if="imageList.length > 0">
                <div v-for="image in imageList" :key="image.id" class="bg-primary py-1 px-3 rounded-md text-primary-content flex flex-row gap-2 items-center">
                  <div class="w-14 h-14 shrink-0">
                    <img :src="image.src" class="w-full h-full object-contain" alt="" />
                  </div>
                  <input v-model="image.name" type="text" :placeholder="$t('story.imageName')" class="input input-bordered input-sm grow min-h-[40px] bg-secondary input-secondary text-secondary-content" @input="touch" />
                  <button v-if="isDeleteImage" class="btn btn-sm btn-error min-h-[40px]" @click="deleteImage(image.id)">{{ $t('common.delete') }}</button>
                </div>
              </template>
              <template v-else>
                <div class="bg-primary p-2 rounded-md text-primary-content">{{ $t('story.noImage') }}</div>
              </template>
            </div>
            <p v-if="imageList.length > 0" class="text-sm pt-2 break-words">{{ $t('story.imageHint') }}</p>
          </div>
          <div class="modal-action sticky bg-base-100 bottom-0 p-2">
            <button class="btn btn-error btn-sm min-h-[40px]" @click="isDeleteImage = !isDeleteImage">{{ isDeleteImage ? $t('story.cancelDeleteImage') : $t('story.deleteImage') }}</button>
            <input ref="addImageButton" class="h-0 w-0" type="file" accept="image/*" @change="addImageData" />
            <button class="btn btn-success btn-sm min-h-[40px]" @click="addImageButton.click()">{{ $t('story.addImage') }}</button>
          </div>
        </div>
      </dialog>
    </template>

    <div v-else class="flex-1 flex items-center justify-center p-4">
      <button class="btn min-h-[44px]" @click="$router.back()">{{ $t('common.back') }}</button>
    </div>
  </div>
</template>
