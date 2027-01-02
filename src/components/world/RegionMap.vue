// 地区地图：表现地点之间的空间关系（层级、相邻、通道类型、旅行时间与通行条件）。
// 与剧情流程图是两个概念：这里不表示叙事跳转，也不生成任何游戏内的地图运行逻辑。
<script setup>
import { ref, computed, onMounted, nextTick } from 'vue'
import { useI18n } from 'vue-i18n'
import { createEntity } from '@/services/world/model'
import { NODE_WIDTH, NODE_HEIGHT, MIN_SCALE, MAX_SCALE, collectLinks, findPair, linkPair, unlinkPair, nodePositions, fitView } from '@/services/world/map'
import { linkKindOptions } from '@/services/world/schema'
import { compact } from '@/services/text'
import { toast } from '@/services/toast'

const props = defineProps({
  world: { type: Object, required: true },
  project: { type: Object, default: null }
})
const emit = defineEmits(['change'])

const { t } = useI18n()
const kinds = linkKindOptions()

const svg = ref(null)
const nodeDialog = ref(null)
const linkDialog = ref(null)
const scale = ref(1)
const offsetX = ref(0)
const offsetY = ref(0)
const selectedId = ref('')
const connecting = ref('')
const search = ref('')
const newName = ref('')
const linkForm = ref({ a: '', b: '', kind: 'road', travelTime: '', condition: '', note: '' })

const touch = () => emit('change')

const locations = computed(() => (props.world && Array.isArray(props.world.locations) ? props.world.locations : []))
const positions = computed(() => nodePositions(props.world))
const pairs = computed(() => collectLinks(props.world))
const selected = computed(() => locations.value.find((item) => item.id === selectedId.value) || null)
const parentOptions = computed(() => locations.value.filter((item) => !selected.value || item.id !== selected.value.id).map((item) => ({ id: item.id, name: item.name || t('world.unnamed') })))

const nodes = computed(() => locations.value.map((item) => {
  const point = positions.value.get(item.id) || { x: 0, y: 0 }
  const parent = item.parentId ? locations.value.find((location) => location.id === item.parentId) : null
  return {
    id: item.id,
    name: item.name || t('world.unnamed'),
    x: point.x,
    y: point.y,
    important: item.important === true,
    passageCount: item.passages.length,
    parentId: parent ? item.parentId : '',
    parentName: parent ? parent.name || t('world.unnamed') : '',
    selected: item.id === selectedId.value
  }
}))

const edges = computed(() => pairs.value.map((pair) => {
  const from = positions.value.get(pair.a) || { x: 0, y: 0 }
  const to = positions.value.get(pair.b) || { x: 0, y: 0 }
  const link = pair.links[0] || {}
  return {
    key: pair.key,
    a: pair.a,
    b: pair.b,
    x1: from.x,
    y1: from.y,
    x2: to.x,
    y2: to.y,
    kind: link.kind || 'road',
    travelTime: link.travelTime || ''
  }
}))

const parentLines = computed(() => nodes.value.filter((node) => node.parentId).map((node) => {
  const parent = positions.value.get(node.parentId) || { x: 0, y: 0 }
  return { key: node.id + '>' + node.parentId, x1: node.x, y1: node.y, x2: parent.x, y2: parent.y }
}))

const searchResults = computed(() => {
  const query = compact(search.value)
  if (!query) return []
  return locations.value
    .filter((item) => compact(item.name).includes(query) || compact(item.key).includes(query))
    .slice(0, 8)
})

const selectedPassages = computed(() => {
  if (!selected.value || !props.project || !Array.isArray(props.project.passage)) return []
  return selected.value.passages
    .map((pid) => props.project.passage.find((passage) => String(passage.pid) === String(pid)))
    .filter(Boolean)
})

const kindClass = (kind) => (kind === 'indoor' ? 'text-info' : (kind === 'special' ? 'text-warning' : 'text-base-content'))
const truncate = (text, max = 10) => {
  const value = String(text == null ? '' : text)
  return value.length > max ? value.slice(0, max) + '…' : value
}

let drag = null

function pointFromEvent(event) {
  const rect = svg.value.getBoundingClientRect()
  return { x: event.clientX - rect.left, y: event.clientY - rect.top }
}

function startDrag(event, payload) {
  event.stopPropagation()
  const point = pointFromEvent(event)
  drag = { ...payload, startX: point.x, startY: point.y, moved: false }
  if (svg.value && svg.value.setPointerCapture) svg.value.setPointerCapture(event.pointerId)
}

const onNodeDown = (event, node) => startDrag(event, { type: 'node', id: node.id, originX: node.x, originY: node.y })
const onEdgeDown = (event, edge) => startDrag(event, { type: 'edge', edge })

function onBackgroundDown(event) {
  const point = pointFromEvent(event)
  drag = { type: 'pan', startX: point.x, startY: point.y, originX: offsetX.value, originY: offsetY.value, moved: false }
  if (svg.value && svg.value.setPointerCapture) svg.value.setPointerCapture(event.pointerId)
}

function onPointerMove(event) {
  if (!drag) return
  const point = pointFromEvent(event)
  const dx = point.x - drag.startX
  const dy = point.y - drag.startY
  if (!drag.moved && (Math.abs(dx) > 4 || Math.abs(dy) > 4)) drag.moved = true
  if (!drag.moved) return
  if (drag.type === 'pan') {
    offsetX.value = drag.originX + dx
    offsetY.value = drag.originY + dy
    return
  }
  if (drag.type === 'node') {
    const location = locations.value.find((item) => item.id === drag.id)
    if (!location) return
    location.map = { x: Math.round(drag.originX + dx / scale.value), y: Math.round(drag.originY + dy / scale.value) }
  }
}

function onPointerUp(event) {
  if (!drag) return
  const current = drag
  drag = null
  if (svg.value && svg.value.hasPointerCapture && svg.value.hasPointerCapture(event.pointerId)) svg.value.releasePointerCapture(event.pointerId)
  if (current.type === 'pan') return
  if (current.moved) {
    if (current.type === 'node') touch()
    return
  }
  if (current.type === 'edge') openLinkDialog(current.edge.a, current.edge.b)
  else onNodeTap(current.id)
}

function onNodeTap(id) {
  if (connecting.value) {
    const source = connecting.value
    connecting.value = ''
    if (source === id) return
    if (!linkPair(props.world, source, id, { kind: 'road', travelTime: '', condition: '', note: '' })) return
    touch()
    openLinkDialog(source, id)
    return
  }
  selectedId.value = id
  if (nodeDialog.value && !nodeDialog.value.open) nodeDialog.value.showModal()
}

function zoomAt(factor, cx, cy) {
  const next = Math.min(MAX_SCALE, Math.max(MIN_SCALE, scale.value * factor))
  const ratio = next / scale.value
  offsetX.value = cx - (cx - offsetX.value) * ratio
  offsetY.value = cy - (cy - offsetY.value) * ratio
  scale.value = next
}

function zoomBy(factor) {
  const rect = svg.value ? svg.value.getBoundingClientRect() : { width: 0, height: 0 }
  zoomAt(factor, rect.width / 2, rect.height / 2)
}

function fit() {
  const rect = svg.value ? svg.value.getBoundingClientRect() : { width: 0, height: 0 }
  const view = fitView(positions.value, rect.width, rect.height)
  scale.value = view.scale
  offsetX.value = view.offsetX
  offsetY.value = view.offsetY
}

function onWheel(event) {
  event.preventDefault()
  const point = pointFromEvent(event)
  zoomAt(event.deltaY < 0 ? 1.1 : 0.9, point.x, point.y)
}

function focusNode(id) {
  const point = positions.value.get(id)
  const rect = svg.value ? svg.value.getBoundingClientRect() : { width: 0, height: 0 }
  if (point) {
    offsetX.value = rect.width / 2 - point.x * scale.value
    offsetY.value = rect.height / 2 - point.y * scale.value
  }
  selectedId.value = id
  search.value = ''
}

function createAtCenter() {
  const name = newName.value.trim()
  if (name.length < 1) {
    toast.error(t('world.nameRequired'))
    return
  }
  if (locations.value.some((item) => item.name === name)) {
    toast.error(t('world.nameExists'))
    return
  }
  const rect = svg.value ? svg.value.getBoundingClientRect() : { width: 0, height: 0 }
  const x = Math.round((rect.width / 2 - offsetX.value) / scale.value)
  const y = Math.round((rect.height / 2 - offsetY.value) / scale.value)
  const entity = createEntity(props.world, 'locations', { name, map: { x, y } })
  touch()
  newName.value = ''
  selectedId.value = entity.id
}

function closeNodeDialog() {
  if (nodeDialog.value && nodeDialog.value.open) nodeDialog.value.close()
}

function startConnecting() {
  if (!selected.value) return
  connecting.value = selected.value.id
  closeNodeDialog()
}

function renameNode(value) {
  if (!selected.value) return
  selected.value.name = value
  touch()
}

function setParent(value) {
  if (!selected.value) return
  selected.value.parentId = value || null
  touch()
}

function toggleImportant(checked) {
  if (!selected.value) return
  selected.value.important = checked
  touch()
}

function openLinkDialog(a, b) {
  const pair = findPair(props.world, a, b)
  const link = pair && pair.links.length > 0 ? pair.links[0] : {}
  linkForm.value = { a, b, kind: link.kind || 'road', travelTime: link.travelTime || '', condition: link.condition || '', note: link.note || '' }
  if (linkDialog.value && !linkDialog.value.open) linkDialog.value.showModal()
}

function closeLinkDialog() {
  if (linkDialog.value && linkDialog.value.open) linkDialog.value.close()
}

function saveLink() {
  linkPair(props.world, linkForm.value.a, linkForm.value.b, linkForm.value)
  touch()
  closeLinkDialog()
}

function removeLink() {
  unlinkPair(props.world, linkForm.value.a, linkForm.value.b)
  touch()
  closeLinkDialog()
}

onMounted(async () => {
  await nextTick()
  fit()
})
</script>

<template>
  <div class="flex flex-col gap-2 h-full min-h-0">
    <p class="px-2 pt-2 text-xs opacity-70 shrink-0">{{ t('world.map.hint') }}</p>

    <div class="px-2 flex flex-wrap gap-2 items-center shrink-0">
      <input v-model="search" type="text" :placeholder="t('world.map.search')" :aria-label="t('world.map.search')" class="input input-bordered input-sm min-h-[44px] flex-1 min-w-[8rem]" />
      <button type="button" class="btn btn-sm min-h-[44px]" :aria-label="t('world.map.zoomIn')" @click="zoomBy(1.2)">＋</button>
      <button type="button" class="btn btn-sm min-h-[44px]" :aria-label="t('world.map.zoomOut')" @click="zoomBy(0.8)">－</button>
      <button type="button" class="btn btn-sm min-h-[44px]" @click="fit">{{ t('world.map.fit') }}</button>
    </div>

    <ul v-if="searchResults.length > 0" class="px-2 flex flex-col gap-1 shrink-0">
      <li v-for="item in searchResults" :key="item.id">
        <button type="button" class="btn btn-sm btn-ghost min-h-[44px] w-full justify-start" @click="focusNode(item.id)">{{ item.name || t('world.unnamed') }}</button>
      </li>
    </ul>

    <div class="px-2 flex gap-2 items-center shrink-0">
      <input v-model="newName" type="text" :placeholder="t('world.map.newName')" :aria-label="t('world.map.newName')" class="input input-bordered input-sm min-h-[44px] flex-1" @keydown.enter="!$event.isComposing && createAtCenter()" />
      <button type="button" class="btn btn-sm min-h-[44px]" @click="createAtCenter">{{ t('world.map.create') }}</button>
    </div>

    <p v-if="connecting" class="px-2 text-xs text-warning shrink-0">{{ t('world.map.connectingHint') }}</p>

    <div class="flex-1 min-h-[260px] px-2 pb-2">
      <svg
        ref="svg"
        class="w-full h-full min-h-[260px] border border-base-300 rounded bg-base-100 touch-none select-none"
        role="application"
        :aria-label="t('world.map.title')"
        @pointerdown="onBackgroundDown"
        @pointermove="onPointerMove"
        @pointerup="onPointerUp"
        @pointercancel="onPointerUp"
        @wheel="onWheel"
      >
        <g :transform="'translate(' + offsetX + ' ' + offsetY + ') scale(' + scale + ')'">
          <line
            v-for="line in parentLines"
            :key="line.key"
            :x1="line.x1"
            :y1="line.y1"
            :x2="line.x2"
            :y2="line.y2"
            class="stroke-base-300"
            stroke-dasharray="4 4"
            stroke-width="1.5"
          />
          <g v-for="edge in edges" :key="edge.key" class="cursor-pointer" @pointerdown="onEdgeDown($event, edge)">
            <line :x1="edge.x1" :y1="edge.y1" :x2="edge.x2" :y2="edge.y2" stroke="transparent" stroke-width="18" />
            <line :x1="edge.x1" :y1="edge.y1" :x2="edge.x2" :y2="edge.y2" stroke="currentColor" :class="kindClass(edge.kind)" stroke-width="2.5" />
            <text v-if="edge.travelTime" :x="(edge.x1 + edge.x2) / 2" :y="(edge.y1 + edge.y2) / 2 - 6" text-anchor="middle" class="fill-base-content text-[10px]">{{ edge.travelTime }}</text>
          </g>
          <g
            v-for="node in nodes"
            :key="node.id"
            :transform="'translate(' + (node.x - NODE_WIDTH / 2) + ' ' + (node.y - NODE_HEIGHT / 2) + ')'"
            class="cursor-move"
            @pointerdown="onNodeDown($event, node)"
          >
            <rect :width="NODE_WIDTH" :height="NODE_HEIGHT" rx="8" stroke-width="2" :class="node.selected ? 'fill-primary/20 stroke-primary' : 'fill-base-100 stroke-base-300'" />
            <text :x="NODE_WIDTH / 2" y="22" text-anchor="middle" class="fill-base-content text-[12px] font-medium">{{ truncate(node.name) }}</text>
            <text :x="NODE_WIDTH / 2" y="38" text-anchor="middle" class="fill-base-content/60 text-[10px]">{{ truncate(node.parentName || t('world.topLevel'), 14) }}</text>
            <text v-if="node.passageCount > 0" :x="NODE_WIDTH / 2" y="52" text-anchor="middle" class="fill-base-content/60 text-[9px]">{{ t('world.map.passageCount', { count: node.passageCount }) }}</text>
            <circle v-if="node.important" :cx="NODE_WIDTH - 12" :cy="12" r="5" class="fill-warning" />
          </g>
        </g>
      </svg>
    </div>

    <div class="px-2 pb-2 flex flex-wrap gap-3 text-xs shrink-0">
      <span v-for="kind in kinds" :key="kind.value" class="flex items-center gap-1">
        <span class="inline-block w-6 border-t-2" :class="kindClass(kind.value)"></span>{{ t(kind.labelKey) }}
      </span>
      <span class="flex items-center gap-1"><span class="inline-block w-6 border-t border-dashed border-base-300"></span>{{ t('world.map.hierarchy') }}</span>
    </div>

    <dialog ref="nodeDialog" class="modal modal-bottom sm:modal-middle">
      <div v-if="selected" class="modal-box flex flex-col gap-2">
        <h3 class="font-bold text-lg pr-8">{{ t('world.map.nodeTitle') }}</h3>
        <label class="form-control">
          <span class="label-text text-xs py-1">{{ t('world.f.name') }}</span>
          <input :value="selected.name" type="text" :aria-label="t('world.f.name')" class="input input-bordered min-h-[44px]" @input="renameNode($event.target.value)" />
        </label>
        <label class="form-control">
          <span class="label-text text-xs py-1">{{ t('world.f.parent') }}</span>
          <select :value="selected.parentId || ''" :aria-label="t('world.f.parent')" class="select select-bordered min-h-[44px]" @change="setParent($event.target.value)">
            <option value="">{{ t('world.none') }}</option>
            <option v-for="option in parentOptions" :key="option.id" :value="option.id">{{ option.name }}</option>
          </select>
        </label>
        <label class="flex items-center gap-3 min-h-[44px] cursor-pointer">
          <input type="checkbox" class="checkbox" :checked="selected.important === true" @change="toggleImportant($event.target.checked)" />
          <span class="text-sm">{{ t('world.f.important') }}</span>
        </label>
        <div>
          <h4 class="font-semibold text-sm mb-1">{{ t('world.map.linkedPassages') }}</h4>
          <p v-if="selectedPassages.length === 0" class="text-xs opacity-70">{{ t('world.map.noPassages') }}</p>
          <ul v-else class="flex flex-col gap-1">
            <li v-for="passage in selectedPassages" :key="passage.pid" class="text-sm flex items-center gap-2">
              <span class="truncate flex-1">{{ passage.name }}</span>
              <router-link v-if="project" :to="'/story/' + project.ifid + '/edit/' + passage.pid" class="link link-primary text-xs shrink-0">{{ t('world.map.open') }}</router-link>
            </li>
          </ul>
        </div>
        <div class="modal-action mt-0 flex-wrap">
          <button type="button" class="btn btn-sm min-h-[44px]" @click="startConnecting">{{ t('world.map.connect') }}</button>
          <button type="button" class="btn btn-sm btn-primary min-h-[44px]" @click="closeNodeDialog">{{ t('world.map.done') }}</button>
        </div>
      </div>
    </dialog>

    <dialog ref="linkDialog" class="modal modal-bottom sm:modal-middle">
      <div class="modal-box flex flex-col gap-2">
        <h3 class="font-bold text-lg pr-8">{{ t('world.map.linkTitle') }}</h3>
        <label class="form-control">
          <span class="label-text text-xs py-1">{{ t('world.map.kind') }}</span>
          <select v-model="linkForm.kind" :aria-label="t('world.map.kind')" class="select select-bordered min-h-[44px]">
            <option v-for="kind in kinds" :key="kind.value" :value="kind.value">{{ t(kind.labelKey) }}</option>
          </select>
        </label>
        <label class="form-control">
          <span class="label-text text-xs py-1">{{ t('world.map.travelTime') }}</span>
          <input v-model="linkForm.travelTime" type="text" :aria-label="t('world.map.travelTime')" class="input input-bordered min-h-[44px]" />
        </label>
        <label class="form-control">
          <span class="label-text text-xs py-1">{{ t('world.map.condition') }}</span>
          <input v-model="linkForm.condition" type="text" :aria-label="t('world.map.condition')" class="input input-bordered min-h-[44px]" />
        </label>
        <label class="form-control">
          <span class="label-text text-xs py-1">{{ t('world.map.note') }}</span>
          <input v-model="linkForm.note" type="text" :aria-label="t('world.map.note')" class="input input-bordered min-h-[44px]" />
        </label>
        <div class="modal-action mt-0 flex-wrap">
          <button type="button" class="btn btn-sm btn-error min-h-[44px]" @click="removeLink">{{ t('world.map.removeLink') }}</button>
          <button type="button" class="btn btn-sm btn-primary min-h-[44px]" @click="saveLink">{{ t('world.map.save') }}</button>
        </div>
      </div>
    </dialog>
  </div>
</template>