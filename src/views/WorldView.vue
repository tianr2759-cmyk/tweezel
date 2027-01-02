// 世界工作区：地点（世界结构）、人物、属性与技能、任务、物品，以及按段落反查关联资料。
// 资料直接保存在工程对象上（story.world），改动后交给自动保存；导出的游戏与 Twee 不读取这些资料。
<script setup>
import { ref, computed, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { storyData } from '@/stores/story'
import { ensureWorld, createEntity, deleteEntity, removePassageRefs, flattenLocations, locationPath } from '@/services/world/model'
import { ENTITY_SCHEMAS, COLLECTION_TABS } from '@/services/world/schema'
import { passageIndex, danglingPassageRefs, findAttributeReferences } from '@/services/world/analysis'
import { compact } from '@/services/text'
import { confirm } from '@/composables/confirm'
import { session } from '@/services/session'
import { toast } from '@/services/toast'
import AppNavbar from '@/components/AppNavbar.vue'
import FieldInput from '@/components/world/FieldInput.vue'
import PickerDialog from '@/components/world/PickerDialog.vue'
import CustomFields from '@/components/world/CustomFields.vue'
import NeighborsEditor from '@/components/world/NeighborsEditor.vue'
import StagesEditor from '@/components/world/StagesEditor.vue'
import ItemTemplatesEditor from '@/components/world/ItemTemplatesEditor.vue'
import ItemExportDialog from '@/components/world/ItemExportDialog.vue'
import RegionMap from '@/components/world/RegionMap.vue'
import FactionRelationsEditor from '@/components/world/FactionRelationsEditor.vue'
import TimeSettings from '@/components/world/TimeSettings.vue'
import EventTemplatePanel from '@/components/world/EventTemplatePanel.vue'

const { t } = useI18n()
const story = storyData()
const route = useRoute()
const touch = () => session.touch && session.touch()

const project = computed(() => story.story.find((item) => item.ifid === route.params.id) || null)
const world = ref(null)
watch(project, (value) => { world.value = value ? ensureWorld(value) : null }, { immediate: true })

const TABS = [...COLLECTION_TABS, 'time', 'map', 'passages']
const PASSAGE_ROW_LIMIT = 200
const tab = ref('locations')
const search = ref('')
const selectedId = ref('')
const newName = ref('')
const passagePickerOpen = ref(false)
const exportOpen = ref(false)

// 从全局搜索跳转过来时，直接打开对应的资料（必须放在状态声明之后）
watch(() => route.query.select, (value) => {
  if (typeof value !== 'string') return
  const [collection, id] = value.split(':')
  if (!ENTITY_SCHEMAS[collection] || !id) return
  tab.value = collection
  selectedId.value = id
  search.value = ''
}, { immediate: true })

const schema = computed(() => ENTITY_SCHEMAS[tab.value] || null)
const collection = computed(() => (world.value && ENTITY_SCHEMAS[tab.value] ? world.value[tab.value] : []))
const selected = computed(() => collection.value.find((entity) => entity.id === selectedId.value) || null)

const matches = (entity, query) => {
  if (!query) return true
  const haystack = [entity.name, entity.key, entity.description, entity.notes, (entity.tags || []).join(' ')].join(' ')
  return compact(haystack).includes(query)
}

const rows = computed(() => {
  if (!world.value || !ENTITY_SCHEMAS[tab.value]) return []
  const query = compact(search.value)
  if (tab.value === 'locations') {
    return flattenLocations(world.value)
      .filter((item) => matches(item.entity, query))
      .map((item) => ({ entity: item.entity, depth: query ? 0 : item.depth, detached: item.detached }))
  }
  return collection.value.filter((entity) => matches(entity, query)).map((entity) => ({ entity, depth: 0, detached: false }))
})

const passageOptions = computed(() => (project.value ? project.value.passage.map((p) => ({ id: String(p.pid), name: p.name })) : []))

const dangling = computed(() => (world.value && project.value ? danglingPassageRefs(world.value, project.value) : []))

const attributeRefs = computed(() => (tab.value === 'attributes' && selected.value && project.value ? findAttributeReferences(project.value, selected.value) : []))

const passageRows = computed(() => {
  if (!world.value || !project.value) return []
  const index = passageIndex(world.value)
  const query = compact(search.value)
  const list = []
  for (const passage of project.value.passage) {
    const pid = String(passage.pid)
    const links = index.get(pid) || []
    if (links.length === 0 && !(query && compact(passage.name).includes(query))) continue
    list.push({ pid, name: passage.name, links })
    if (list.length >= PASSAGE_ROW_LIMIT) break
  }
  return list
})

const tabLabel = (id) => {
  if (id === 'time') return t('world.time.title')
  if (id === 'map') return t('world.map.title')
  if (id === 'passages') return t('world.tabPassages')
  return t(ENTITY_SCHEMAS[id].labelKey)
}

function selectTab(id) {
  tab.value = id
  selectedId.value = ''
  search.value = ''
}

const optionsFor = (target, selfId) => {
  if (!world.value || !Array.isArray(world.value[target])) return []
  return world.value[target].filter((entity) => entity.id !== selfId).map((entity) => ({ id: entity.id, name: entity.name || t('world.unnamed') }))
}

function subtitle(entity) {
  if (tab.value === 'locations') {
    const parents = locationPath(world.value, entity.id).slice(0, -1)
    return parents.length > 0 ? parents.map((item) => item.name || t('world.unnamed')).join(' / ') : t('world.topLevel')
  }
  if (tab.value === 'npcs') return [entity.role, entity.faction, entity.job].filter(Boolean).join(' · ')
  if (tab.value === 'attributes') return [t('world.kind.' + entity.kind), entity.variable].filter(Boolean).join(' · ')
  if (tab.value === 'quests') return [t('world.type.' + entity.type), t('world.stageCount', { count: entity.stages.length })].join(' · ')
  if (tab.value === 'items') return [entity.category, entity.rarity].filter(Boolean).join(' · ')
  if (tab.value === 'worldStates') return entity.variable
  if (tab.value === 'events') return t('world.eventKind.' + entity.kind)
  if (tab.value === 'factions') return entity.description
  return ''
}

const itemAttributes = computed(() => (tab.value === 'items' && world.value && world.value.itemConfig && Array.isArray(world.value.itemConfig.attributes) ? world.value.itemConfig.attributes : []))

function setItemAttr(key, value) {
  if (!selected.value) return
  if (!selected.value.attrs || typeof selected.value.attrs !== 'object') selected.value.attrs = {}
  selected.value.attrs[key] = value
  touch()
}

function applyItemConfig(next) {
  if (!world.value) return
  world.value.itemConfig = next
  touch()
}

function applyTime(next) {
  if (!world.value) return
  world.value.time = next
}

function applyNpcTime(payload) {
  if (!world.value || !payload) return
  const npc = world.value.npcs.find((item) => item.id === payload.id)
  if (npc) npc[payload.key] = payload.value
}

const passageName = (pid) => {
  const passage = project.value ? project.value.passage.find((item) => String(item.pid) === String(pid)) : null
  return passage ? passage.name : t('world.passages.missing', { pid })
}

const openModal = (id) => {
  const element = document.getElementById(id)
  if (element && !element.open) element.showModal()
}
const closeModal = (id) => {
  const element = document.getElementById(id)
  if (element && element.open) element.close()
}

function addEntity() {
  const name = newName.value.trim()
  if (name.length < 1) {
    toast.error(t('world.nameRequired'))
    return
  }
  if (collection.value.some((entity) => entity.name === name)) {
    toast.error(t('world.nameExists'))
    return
  }
  const entity = createEntity(world.value, tab.value, { name })
  touch()
  selectedId.value = entity.id
  newName.value = ''
  closeModal('world-create-modal')
}

async function removeEntity() {
  const entity = selected.value
  if (!entity) return
  const ok = await confirm({
    title: t('common.delete'),
    message: t('world.deleteConfirm', { name: entity.name || t('world.unnamed') }),
    confirmText: t('common.delete'),
    cancelText: t('common.cancel'),
    danger: true
  })
  if (!ok) return
  deleteEntity(world.value, tab.value, entity.id)
  touch()
  selectedId.value = ''
  toast.success(t('world.deleted'))
}

function cleanDangling() {
  const items = dangling.value.slice()
  for (const item of items) removePassageRefs(world.value, item.pid)
  touch()
}

function openEntity(link) {
  tab.value = link.collection
  selectedId.value = link.id
  search.value = ''
}
</script>

<template>
  <div class="relative flex flex-col h-full min-h-0">
    <AppNavbar :title="project ? t('world.title') + ' · ' + project.title : t('common.back')" />

    <template v-if="project && world">
      <div class="px-2 pt-2 shrink-0">
        <div role="tablist" class="flex gap-1 overflow-x-auto pb-1">
          <button v-for="id in TABS" :key="id" type="button" role="tab" :aria-selected="tab === id" class="btn btn-sm min-h-[44px] shrink-0" :class="tab === id ? 'btn-primary' : 'btn-ghost'" @click="selectTab(id)">
            {{ tabLabel(id) }}
          </button>
        </div>
      </div>

      <div v-if="dangling.length > 0" class="px-2 pt-2 shrink-0">
        <div role="alert" class="alert alert-warning text-sm flex flex-col sm:flex-row gap-2 items-start">
          <span class="flex-1">{{ t('world.dangling.title', { count: dangling.length }) }}</span>
          <button type="button" class="btn btn-sm min-h-[40px]" @click="cleanDangling">{{ t('world.dangling.clean') }}</button>
        </div>
      </div>

      <template v-if="selected">
        <div class="flex-1 min-h-0 overflow-auto px-2 pb-8">
          <div class="flex gap-2 py-2">
            <button type="button" class="btn btn-sm min-h-[44px]" @click="selectedId = ''">{{ t('world.back') }}</button>
            <button type="button" class="btn btn-sm btn-error min-h-[44px] ml-auto" @click="removeEntity">{{ t('common.delete') }}</button>
          </div>

          <div class="flex flex-col gap-2">
            <FieldInput v-for="field in schema.fields" :key="field.key" :field="field" v-model="selected[field.key]" :options="field.target ? optionsFor(field.target, selected.id) : []" @change="touch" />
          </div>

          <NeighborsEditor v-if="tab === 'locations'" v-model="selected.neighbors" :options="optionsFor('locations', selected.id)" @change="touch" />
          <StagesEditor v-if="tab === 'quests'" v-model="selected.stages" @change="touch" />

          <section v-if="tab === 'items'" class="mt-4 flex flex-col gap-2">
            <h2 class="font-semibold text-sm">{{ t('world.items.attributes') }}</h2>
            <p v-if="itemAttributes.length === 0" class="text-xs opacity-70">{{ t('world.items.noAttributes') }}</p>
            <div v-for="attribute in itemAttributes" :key="attribute.key" class="form-control">
              <label class="label py-1" :for="'world-attr-' + attribute.key"><span class="label-text text-xs">{{ attribute.label || attribute.key }}</span></label>
              <input :id="'world-attr-' + attribute.key" :value="(selected.attrs && selected.attrs[attribute.key]) || ''" type="text" class="input input-bordered w-full min-h-[44px]" @input="setItemAttr(attribute.key, $event.target.value)" />
            </div>
            <button type="button" class="btn btn-sm min-h-[44px] self-start" @click="exportOpen = true">{{ t('world.items.configButton') }}</button>
          </section>

          <section v-if="tab === 'items'" class="mt-4">
            <h2 class="font-semibold text-sm mb-2">{{ t('world.items.templates') }}</h2>
            <ItemTemplatesEditor v-model="selected.templates" @change="touch" />
          </section>

          <FactionRelationsEditor v-if="tab === 'factions'" v-model="selected.relations" :options="optionsFor('factions', selected.id)" @change="touch" />
          <EventTemplatePanel v-if="tab === 'events'" v-model="world.eventTemplates" :event="selected" @change="touch" />

          <section class="mt-4">
            <h2 class="font-semibold text-sm mb-1">{{ t('world.passages.title') }}</h2>
            <p class="text-xs opacity-70 mb-2">{{ t('world.passages.count', { count: selected.passages.length }) }}</p>
            <button type="button" class="btn btn-sm min-h-[44px]" @click="passagePickerOpen = true">{{ t('world.passages.pick') }}</button>
            <ul v-if="selected.passages.length > 0" class="mt-2 flex flex-col gap-1">
              <li v-for="pid in selected.passages" :key="pid" class="text-sm flex items-center gap-2">
                <span class="truncate flex-1">{{ passageName(pid) }}</span>
                <router-link :to="`/story/${project.ifid}/edit/${pid}`" class="link link-primary text-xs shrink-0">{{ t('world.passages.open') }}</router-link>
              </li>
            </ul>
          </section>

          <section v-if="tab === 'attributes'" class="mt-4">
            <h2 class="font-semibold text-sm mb-1">{{ t('world.analysis.title') }}</h2>
            <p class="text-xs opacity-70 mb-2">{{ t('world.analysis.hint') }}</p>
            <p v-if="attributeRefs.length === 0" class="text-sm">{{ t('world.analysis.none') }}</p>
            <ul v-else class="flex flex-col gap-1">
              <li v-for="ref in attributeRefs" :key="ref.pid" class="text-sm flex items-center gap-2">
                <span class="truncate flex-1">{{ ref.name }}</span>
                <span class="badge badge-sm shrink-0">{{ ref.reasons.map((reason) => t('world.analysis.' + reason)).join(' / ') }}</span>
                <router-link :to="`/story/${project.ifid}/edit/${ref.pid}`" class="link link-primary text-xs shrink-0">{{ t('world.passages.open') }}</router-link>
              </li>
            </ul>
          </section>

          <section class="mt-4">
            <h2 class="font-semibold text-sm mb-2">{{ t('world.fields.title') }}</h2>
            <CustomFields v-model="selected.fields" @change="touch" />
          </section>

          <p class="text-xs opacity-60 mt-4">{{ t('world.exportHint') }}</p>
        </div>

        <PickerDialog v-model:open="passagePickerOpen" :title="t('world.passages.title')" :options="passageOptions" v-model="selected.passages" @change="touch" />
      </template>

      <template v-else-if="tab === 'map'">
        <RegionMap :world="world" :project="project" @change="touch" />
      </template>

      <template v-else-if="tab === 'time'">
        <TimeSettings :time="world.time" :npcs="world.npcs" @update:time="applyTime" @update:npc="applyNpcTime" @change="touch" />
      </template>

      <template v-else-if="tab === 'passages'">
        <div class="p-2 shrink-0">
          <input v-model="search" type="text" :placeholder="t('world.byPassage.search')" :aria-label="t('world.byPassage.search')" class="input input-bordered w-full min-h-[44px]" />
        </div>
        <div class="flex-1 min-h-0 overflow-auto px-2 pb-8">
          <p class="text-xs opacity-70 px-1 pb-2">{{ t('world.byPassage.hint') }}</p>
          <ul class="flex flex-col gap-2">
            <li v-for="row in passageRows" :key="row.pid" class="border border-base-300 rounded p-2">
              <div class="flex items-center gap-2">
                <span class="truncate flex-1 font-medium">{{ row.name }}</span>
                <router-link :to="`/story/${project.ifid}/edit/${row.pid}`" class="link link-primary text-xs shrink-0">{{ t('world.passages.open') }}</router-link>
              </div>
              <p v-if="row.links.length === 0" class="text-xs opacity-60 mt-1">{{ t('world.byPassage.empty') }}</p>
              <ul v-else class="mt-1 flex flex-wrap gap-1">
                <li v-for="link in row.links" :key="link.collection + '-' + link.id">
                  <button type="button" class="badge badge-outline min-h-[32px] px-2" @click="openEntity(link)">{{ link.name || t('world.unnamed') }} · {{ tabLabel(link.collection) }}</button>
                </li>
              </ul>
            </li>
          </ul>
        </div>
      </template>

      <template v-else>
        <div class="p-2 shrink-0">
          <input v-model="search" type="text" :placeholder="t('world.search')" :aria-label="t('world.search')" class="input input-bordered w-full min-h-[44px]" />
        </div>
        <div v-if="tab === 'items'" class="px-2 pb-2 shrink-0">
          <button type="button" class="btn btn-sm min-h-[44px]" @click="exportOpen = true">{{ t('world.items.configButton') }}</button>
        </div>
        <div class="flex-1 min-h-0 overflow-auto px-2 pb-28">
          <p v-if="rows.length === 0" class="p-4 text-sm opacity-70">{{ t('world.empty') }}</p>
          <ul v-else class="flex flex-col">
            <li v-for="row in rows" :key="row.entity.id">
              <button type="button" class="w-full text-left py-3 pr-3 min-h-[48px] rounded hover:bg-black/20 flex flex-col" :style="{ paddingLeft: 12 + row.depth * 16 + 'px' }" @click="selectedId = row.entity.id">
                <span class="truncate font-medium">
                  {{ row.entity.name || t('world.unnamed') }}
                  <span v-if="row.entity.important" class="badge badge-sm ml-1">{{ t('world.f.important') }}</span>
                  <span v-if="row.detached" class="badge badge-sm badge-warning ml-1">{{ t('world.detached') }}</span>
                </span>
                <span class="text-xs opacity-70 truncate">{{ subtitle(row.entity) }}</span>
              </button>
            </li>
          </ul>
        </div>
        <div class="tw-fab-row">
          <button type="button" class="btn btn-primary btn-circle min-h-[56px] min-w-[56px] shadow-lg" :aria-label="t('world.add')" @click="openModal('world-create-modal')">
            <svg fill="none" viewBox="0 0 24 24" stroke-width="1.5" stroke="currentColor" class="w-6 h-6"><path stroke-linecap="round" stroke-linejoin="round" d="M12 4.5v15m7.5-7.5h-15" /></svg>
          </button>
        </div>
      </template>

      <ItemExportDialog v-model:open="exportOpen" :config="world.itemConfig" :items="world.items" @update:config="applyItemConfig" @change="touch" />

      <dialog id="world-create-modal" class="modal modal-bottom sm:modal-middle">
        <div class="modal-box">
          <form method="dialog">
            <button class="btn btn-circle btn-ghost absolute right-2 top-2 min-h-[44px] min-w-[44px]" :aria-label="t('common.close')">✕</button>
          </form>
          <h3 class="font-bold text-lg mb-4 pr-8">{{ t('world.addTitle', { label: tabLabel(tab) }) }}</h3>
          <input v-model="newName" type="text" :placeholder="t('world.namePlaceholder')" :aria-label="t('world.namePlaceholder')" class="input input-bordered w-full min-h-[44px]" @keydown.enter="!$event.isComposing && addEntity()" />
          <div class="modal-action">
            <button type="button" class="btn btn-success min-h-[44px]" @click="addEntity">{{ t('world.add') }}</button>
          </div>
        </div>
      </dialog>
    </template>

    <div v-else class="flex-1 flex items-center justify-center p-4">
      <button type="button" class="btn min-h-[44px]" @click="$router.back()">{{ t('common.back') }}</button>
    </div>
  </div>
</template>