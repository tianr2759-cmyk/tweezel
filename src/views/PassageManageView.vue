// 段落管理：搜索与筛选、标签与分组、颜色分类、起始段落、孤立与断链提示、入站出站查询、复制与重命名，以及段落关系图。
<script setup>
import { ref, computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { storyData } from '@/stores/story'
import { analyzePassageLinks } from '@/services/linkAnalysis'
import { orphanPassages, passageLinks, copyPassage, applyRename } from '@/services/passageLinks'
import { PASSAGE_COLORS, colorHex } from '@/services/passageMeta'
import { ensureWorld, removePassageRefs } from '@/services/world/model'
import { compact } from '@/services/text'
import { confirm } from '@/composables/confirm'
import { session } from '@/services/session'
import { toast } from '@/services/toast'
import AppNavbar from '@/components/AppNavbar.vue'
import RenameDialog from '@/components/passage/RenameDialog.vue'
import PassageGraph from '@/components/passage/PassageGraph.vue'
import GlobalSearchPanel from '@/components/passage/GlobalSearchPanel.vue'
import VariableAnalysisPanel from '@/components/passage/VariableAnalysisPanel.vue'

const { t } = useI18n()
const story = storyData()
const route = useRoute()
const router = useRouter()
const touch = () => session.touch && session.touch()

const project = computed(() => story.story.find((item) => item.ifid === route.params.id) || null)
const passages = computed(() => (project.value ? project.value.passage : []))

const mode = ref('list')
const search = ref('')
const groupFilter = ref('')
const colorFilter = ref('')
const onlyOrphans = ref(false)
const onlyBroken = ref(false)
const renamePid = ref('')
const renameOpen = ref(false)
const linksPid = ref('')
const metaPid = ref('')

const analysis = computed(() => (project.value ? analyzePassageLinks(project.value) : null))
const orphanIds = computed(() => new Set(project.value ? orphanPassages(project.value).map((item) => item.pid) : []))
const brokenIds = computed(() => {
  const set = new Set()
  if (!analysis.value) return set
  for (const passage of passages.value) {
    const info = analysis.value.byPid.get(String(passage.pid))
    if (info && info.broken.length > 0) set.add(String(passage.pid))
  }
  return set
})
const groups = computed(() => [...new Set(passages.value.map((passage) => (passage.group || '').trim()).filter(Boolean))].sort())

const rows = computed(() => {
  const query = compact(search.value)
  return passages.value.filter((passage) => {
    const pid = String(passage.pid)
    if (groupFilter.value && (passage.group || '').trim() !== groupFilter.value) return false
    if (colorFilter.value && (passage.color || '') !== colorFilter.value) return false
    if (onlyOrphans.value && !orphanIds.value.has(pid)) return false
    if (onlyBroken.value && !brokenIds.value.has(pid)) return false
    if (!query) return true
    return compact([passage.name, passage.tags, passage.group].join(' ')).includes(query)
  })
})

const isStart = (pid) => !!project.value && String(project.value.startNode) === String(pid)
const linksTarget = computed(() => passages.value.find((passage) => String(passage.pid) === String(linksPid.value)) || null)
const links = computed(() => (project.value && linksTarget.value ? passageLinks(project.value, linksPid.value) : { inbound: [], outbound: [], broken: [] }))
const metaTarget = computed(() => passages.value.find((passage) => String(passage.pid) === String(metaPid.value)) || null)

const openModal = (id) => {
  const element = document.getElementById(id)
  if (element && !element.open) element.showModal()
}
const closeModal = (id) => {
  const element = document.getElementById(id)
  if (element && element.open) element.close()
}

function startRename(pid) {
  renamePid.value = String(pid)
  renameOpen.value = true
}

function onRename(payload) {
  if (!project.value || !renamePid.value) return
  const result = applyRename(project.value, renamePid.value, payload.name, { updateLinks: payload.updateLinks })
  if (!result.ok) return
  touch()
  toast.success(result.updated > 0 ? t('passage.renamedUpdated', { count: result.updated }) : t('passage.renamed'))
}

function copy(pid) {
  if (!project.value) return
  const created = copyPassage(project.value, pid, t('passage.copySuffix'))
  if (!created) return
  touch()
  toast.success(t('passage.copied'))
}

function setStart(pid) {
  if (!project.value) return
  project.value.startNode = String(pid)
  touch()
  toast.success(t('passage.startSet'))
}

async function remove(pid) {
  if (!project.value) return
  const target = passages.value.find((passage) => String(passage.pid) === String(pid))
  if (!target) return
  const ok = await confirm({
    title: t('common.delete'),
    message: t('passage.deleteConfirm', { name: target.name }),
    confirmText: t('common.delete'),
    cancelText: t('common.cancel'),
    danger: true
  })
  if (!ok) return
  project.value.passage = passages.value.filter((passage) => String(passage.pid) !== String(pid))
  removePassageRefs(ensureWorld(project.value), pid)
  touch()
  toast.success(t('passage.deleted'))
}

function showLinks(pid) {
  linksPid.value = String(pid)
  openModal('passage-links-modal')
}

function showMeta(pid) {
  metaPid.value = String(pid)
  openModal('passage-meta-modal')
}

function updateMeta(key, value) {
  if (!metaTarget.value) return
  metaTarget.value[key] = value
  touch()
}

function openPassage(pid) {
  if (!project.value) return
  router.push('/story/' + project.value.ifid + '/edit/' + pid)
}
</script>

<template>
  <div class="relative flex flex-col h-full min-h-0">
    <AppNavbar :title="project ? t('passage.title') + ' · ' + project.title : t('common.back')" />

    <template v-if="project">
      <div class="px-2 pt-2 shrink-0">
        <div role="tablist" class="flex gap-1 pb-1 overflow-x-auto">
          <button type="button" role="tab" :aria-selected="mode === 'list'" class="btn btn-sm min-h-[44px]" :class="mode === 'list' ? 'btn-primary' : 'btn-ghost'" @click="mode = 'list'">{{ t('passage.list') }}</button>
          <button type="button" role="tab" :aria-selected="mode === 'graph'" class="btn btn-sm min-h-[44px]" :class="mode === 'graph' ? 'btn-primary' : 'btn-ghost'" @click="mode = 'graph'">{{ t('passage.graph.title') }}</button>
          <button type="button" role="tab" :aria-selected="mode === 'search'" class="btn btn-sm min-h-[44px] shrink-0" :class="mode === 'search' ? 'btn-primary' : 'btn-ghost'" @click="mode = 'search'">{{ t('search.title') }}</button>
          <button type="button" role="tab" :aria-selected="mode === 'analysis'" class="btn btn-sm min-h-[44px] shrink-0" :class="mode === 'analysis' ? 'btn-primary' : 'btn-ghost'" @click="mode = 'analysis'">{{ t('analysis.title') }}</button>
        </div>
      </div>

      <template v-if="mode === 'graph'">
        <PassageGraph :story="project" @open="openPassage" />
      </template>

      <template v-else-if="mode === 'search'">
        <GlobalSearchPanel :project="project" @change="touch" />
      </template>

      <template v-else-if="mode === 'analysis'">
        <VariableAnalysisPanel :project="project" />
      </template>

      <template v-else>
        <div class="px-2 pb-2 flex flex-col gap-2 shrink-0">
          <input v-model="search" type="text" :placeholder="t('passage.search')" :aria-label="t('passage.search')" class="input input-bordered w-full min-h-[44px]" />
          <div class="flex flex-wrap gap-2">
            <select id="passage-group-filter" v-model="groupFilter" :aria-label="t('passage.group')" class="select select-bordered select-sm min-h-[44px]">
              <option value="">{{ t('passage.allGroups') }}</option>
              <option v-for="group in groups" :key="group" :value="group">{{ group }}</option>
            </select>
            <select id="passage-color-filter" v-model="colorFilter" :aria-label="t('passage.color')" class="select select-bordered select-sm min-h-[44px]">
              <option value="">{{ t('passage.allColors') }}</option>
              <option v-for="color in PASSAGE_COLORS" :key="color.value" :value="color.value">{{ t('passage.colors.' + color.value) }}</option>
            </select>
            <label class="flex items-center gap-2 min-h-[44px] cursor-pointer">
              <input v-model="onlyOrphans" type="checkbox" class="checkbox checkbox-sm" />
              <span class="text-sm">{{ t('passage.onlyOrphans') }}</span>
            </label>
            <label class="flex items-center gap-2 min-h-[44px] cursor-pointer">
              <input v-model="onlyBroken" type="checkbox" class="checkbox checkbox-sm" />
              <span class="text-sm">{{ t('passage.onlyBroken') }}</span>
            </label>
          </div>
          <p class="text-xs opacity-70">{{ t('passage.summary', { count: passages.length, orphans: orphanIds.size, broken: brokenIds.size }) }}</p>
          <p v-if="orphanIds.size > 0" class="text-xs opacity-70">{{ t('passage.orphanHint') }}</p>
        </div>

        <div class="flex-1 min-h-0 overflow-auto px-2 pb-8">
          <p v-if="rows.length === 0" class="p-4 text-sm opacity-70">{{ t('passage.empty') }}</p>
          <ul v-else class="flex flex-col">
            <li v-for="passage in rows" :key="passage.pid" class="relative flex items-center border-b border-base-300">
              <span v-if="colorHex(passage.color)" class="w-2 h-8 rounded ml-1 shrink-0" :style="{ backgroundColor: colorHex(passage.color) }"></span>
              <router-link :to="'/story/' + project.ifid + '/edit/' + passage.pid" class="flex-1 min-w-0 py-3 px-2">
                <span class="block truncate font-medium">{{ passage.name }}</span>
                <span class="flex flex-wrap gap-1 mt-1">
                  <span v-if="isStart(passage.pid)" class="badge badge-sm badge-primary">{{ t('passage.start') }}</span>
                  <span v-if="orphanIds.has(String(passage.pid))" class="badge badge-sm badge-warning">{{ t('passage.orphan') }}</span>
                  <span v-if="brokenIds.has(String(passage.pid))" class="badge badge-sm badge-error">{{ t('passage.broken') }}</span>
                  <span v-if="passage.group" class="badge badge-sm badge-outline">{{ passage.group }}</span>
                  <span v-if="passage.tags" class="text-xs opacity-70 truncate">[{{ passage.tags }}]</span>
                </span>
              </router-link>
              <div class="dropdown dropdown-bottom dropdown-end">
                <div tabindex="0" role="button" class="btn btn-ghost btn-square min-h-[44px] min-w-[44px]" :aria-label="t('common.more')">
                  <svg fill="none" viewBox="0 0 24 24" class="inline-block w-5 h-5 stroke-current"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 12h.01M12 12h.01M19 12h.01M6 12a1 1 0 11-2 0 1 1 0 012 0zm7 0a1 1 0 11-2 0 1 1 0 012 0zm7 0a1 1 0 11-2 0 1 1 0 012 0z"></path></svg>
                </div>
                <ul class="dropdown-content z-[1] menu p-2 bg-base-100 text-base-content rounded-box shadow-xl">
                  <li><button class="min-h-[44px]" @click="startRename(passage.pid)">{{ t('passage.rename') }}</button></li>
                  <li><button class="min-h-[44px]" @click="copy(passage.pid)">{{ t('passage.copy') }}</button></li>
                  <li><button class="min-h-[44px]" @click="showMeta(passage.pid)">{{ t('passage.meta') }}</button></li>
                  <li><button class="min-h-[44px]" @click="showLinks(passage.pid)">{{ t('passage.links') }}</button></li>
                  <li><button class="min-h-[44px]" :disabled="isStart(passage.pid)" @click="setStart(passage.pid)">{{ t('passage.setStart') }}</button></li>
                  <li><button class="bg-error text-error-content min-h-[44px]" @click="remove(passage.pid)">{{ t('common.delete') }}</button></li>
                </ul>
              </div>
            </li>
          </ul>
        </div>
      </template>

      <RenameDialog v-model:open="renameOpen" :story="project" :pid="renamePid" @confirm="onRename" />

      <dialog id="passage-links-modal" class="modal modal-bottom sm:modal-middle">
        <div class="modal-box flex flex-col gap-2 max-h-[80vh]">
          <h3 class="font-bold text-lg pr-8">{{ t('passage.links') }}<span v-if="linksTarget"> · {{ linksTarget.name }}</span></h3>
          <div class="flex-1 min-h-0 overflow-auto flex flex-col gap-3">
            <section>
              <h4 class="font-semibold text-sm mb-1">{{ t('passage.inbound') }}</h4>
              <p v-if="links.inbound.length === 0" class="text-xs opacity-70">{{ t('passage.noInbound') }}</p>
              <ul v-else class="flex flex-col gap-1">
                <li v-for="item in links.inbound" :key="item.pid">
                  <router-link :to="'/story/' + project.ifid + '/edit/' + item.pid" class="link link-primary text-sm" @click="closeModal('passage-links-modal')">{{ item.name }}</router-link>
                </li>
              </ul>
            </section>
            <section>
              <h4 class="font-semibold text-sm mb-1">{{ t('passage.outbound') }}</h4>
              <p v-if="links.outbound.length === 0 && links.broken.length === 0" class="text-xs opacity-70">{{ t('passage.noOutbound') }}</p>
              <ul v-else class="flex flex-col gap-1">
                <li v-for="item in links.outbound" :key="item.pid">
                  <router-link :to="'/story/' + project.ifid + '/edit/' + item.pid" class="link link-primary text-sm" @click="closeModal('passage-links-modal')">{{ item.name }}</router-link>
                </li>
                <li v-for="item in links.broken" :key="item.name" class="text-sm">
                  {{ item.name }} <span class="badge badge-sm badge-error">{{ t('passage.missing') }}</span>
                </li>
              </ul>
            </section>
          </div>
          <div class="modal-action mt-0">
            <button type="button" class="btn btn-sm min-h-[44px]" @click="closeModal('passage-links-modal')">{{ t('common.close') }}</button>
          </div>
        </div>
      </dialog>

      <dialog id="passage-meta-modal" class="modal modal-bottom sm:modal-middle">
        <div v-if="metaTarget" class="modal-box flex flex-col gap-2">
          <h3 class="font-bold text-lg pr-8">{{ t('passage.meta') }} · {{ metaTarget.name }}</h3>
          <label class="form-control">
            <span class="label-text text-xs py-1">{{ t('passage.tags') }}</span>
            <input :value="metaTarget.tags" type="text" :aria-label="t('passage.tags')" class="input input-bordered min-h-[44px]" @input="updateMeta('tags', $event.target.value)" />
          </label>
          <label class="form-control">
            <span class="label-text text-xs py-1">{{ t('passage.group') }}</span>
            <input :value="metaTarget.group || ''" type="text" :placeholder="t('passage.groupPlaceholder')" :aria-label="t('passage.group')" class="input input-bordered min-h-[44px]" @input="updateMeta('group', $event.target.value)" />
          </label>
          <label class="form-control">
            <span class="label-text text-xs py-1">{{ t('passage.color') }}</span>
            <select :value="metaTarget.color || ''" :aria-label="t('passage.color')" class="select select-bordered min-h-[44px]" @change="updateMeta('color', $event.target.value || undefined)">
              <option value="">{{ t('passage.colors.none') }}</option>
              <option v-for="color in PASSAGE_COLORS" :key="color.value" :value="color.value">{{ t('passage.colors.' + color.value) }}</option>
            </select>
          </label>
          <p class="text-xs opacity-70">{{ t('passage.metaHint') }}</p>
          <div class="modal-action mt-0">
            <button type="button" class="btn btn-sm min-h-[44px]" @click="closeModal('passage-meta-modal')">{{ t('common.close') }}</button>
          </div>
        </div>
      </dialog>
    </template>

    <div v-else class="flex-1 flex items-center justify-center p-4">
      <button type="button" class="btn min-h-[44px]" @click="$router.back()">{{ t('common.back') }}</button>
    </div>
  </div>
</template>