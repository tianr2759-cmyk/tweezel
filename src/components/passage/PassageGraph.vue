// 段落关系图：表现叙事跳转关系（与地区地图的空间关系是两个概念）。
// 点击节点跳到对应段落的编辑器。
<script setup>
import { ref, computed, onMounted, nextTick } from 'vue'
import { useI18n } from 'vue-i18n'
import { analyzePassageLinks } from '@/services/linkAnalysis'
import { colorHex } from '@/services/passageMeta'
import { fitView, MIN_SCALE, MAX_SCALE } from '@/services/world/map'

const props = defineProps({
  story: { type: Object, required: true }
})
const emit = defineEmits(['open'])

const { t } = useI18n()
const svg = ref(null)
const scale = ref(1)
const offsetX = ref(0)
const offsetY = ref(0)

const MAX_NODES = 300
const NODE_WIDTH = 150
const NODE_HEIGHT = 52
const COL_GAP = 220
const ROW_GAP = 80

const passages = computed(() => (props.story && Array.isArray(props.story.passage) ? props.story.passage : []))
const shown = computed(() => passages.value.slice(0, MAX_NODES))
const analysis = computed(() => analyzePassageLinks(props.story))
const byName = computed(() => new Map(passages.value.map((passage) => [passage.name, passage])))
const startPid = computed(() => String(props.story ? props.story.startNode : ''))

// 层级布局：从起始段落出发按静态出站链接分层，够不到的放在最后一列。
const layout = computed(() => {
  const list = shown.value
  const ids = new Set(list.map((passage) => String(passage.pid)))
  const depth = new Map()
  const queue = []
  if (ids.has(startPid.value)) {
    depth.set(startPid.value, 0)
    queue.push(startPid.value)
  }
  while (queue.length > 0) {
    const pid = queue.shift()
    const info = analysis.value.byPid.get(pid)
    if (!info) continue
    for (const name of info.outbound) {
      const target = byName.value.get(name)
      if (!target || !ids.has(String(target.pid)) || depth.has(String(target.pid))) continue
      depth.set(String(target.pid), depth.get(pid) + 1)
      queue.push(String(target.pid))
    }
  }
  const maxDepth = depth.size > 0 ? Math.max(...depth.values()) : 0
  const columns = new Map()
  for (const passage of list) {
    const pid = String(passage.pid)
    const column = depth.has(pid) ? depth.get(pid) : maxDepth + 1
    if (!columns.has(column)) columns.set(column, [])
    columns.get(column).push(passage)
  }
  const positions = new Map()
  for (const [column, items] of columns) {
    items.forEach((passage, row) => {
      positions.set(String(passage.pid), { x: 90 + column * COL_GAP, y: 60 + row * ROW_GAP })
    })
  }
  return positions
})

const nodes = computed(() => shown.value.map((passage) => {
  const pid = String(passage.pid)
  const point = layout.value.get(pid) || { x: 0, y: 0 }
  const info = analysis.value.byPid.get(pid) || { outbound: [], broken: [] }
  return {
    pid,
    name: passage.name,
    x: point.x,
    y: point.y,
    start: pid === startPid.value,
    broken: info.broken.length > 0,
    hex: colorHex(passage.color)
  }
}))

const edges = computed(() => {
  const list = []
  for (const passage of shown.value) {
    const from = layout.value.get(String(passage.pid))
    const info = analysis.value.byPid.get(String(passage.pid))
    if (!from || !info) continue
    for (const name of info.outbound) {
      const target = byName.value.get(name)
      if (!target) continue
      const to = layout.value.get(String(target.pid))
      if (!to) continue
      list.push({ key: passage.pid + '>' + target.pid, x1: from.x, y1: from.y, x2: to.x, y2: to.y })
    }
  }
  return list
})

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
  drag = { ...payload, startX: point.x, startY: point.y, originX: offsetX.value, originY: offsetY.value, moved: false }
  if (svg.value && svg.value.setPointerCapture) svg.value.setPointerCapture(event.pointerId)
}

const onNodeDown = (event, node) => startDrag(event, { type: 'node', node })
const onBackgroundDown = (event) => startDrag(event, { type: 'pan' })

function onPointerMove(event) {
  if (!drag) return
  const point = pointFromEvent(event)
  const dx = point.x - drag.startX
  const dy = point.y - drag.startY
  if (!drag.moved && (Math.abs(dx) > 4 || Math.abs(dy) > 4)) drag.moved = true
  if (!drag.moved) return
  offsetX.value = drag.originX + dx
  offsetY.value = drag.originY + dy
}

function onPointerUp(event) {
  if (!drag) return
  const current = drag
  drag = null
  if (svg.value && svg.value.hasPointerCapture && svg.value.hasPointerCapture(event.pointerId)) svg.value.releasePointerCapture(event.pointerId)
  if (current.type === 'node' && !current.moved) emit('open', current.node.pid)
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
  const view = fitView(layout.value, rect.width, rect.height)
  scale.value = view.scale
  offsetX.value = view.offsetX
  offsetY.value = view.offsetY
}

function onWheel(event) {
  event.preventDefault()
  const point = pointFromEvent(event)
  zoomAt(event.deltaY < 0 ? 1.1 : 0.9, point.x, point.y)
}

onMounted(async () => {
  await nextTick()
  fit()
})
</script>

<template>
  <div class="flex flex-col gap-2 h-full min-h-0">
    <div class="px-2 flex flex-wrap gap-2 items-center shrink-0">
      <button type="button" class="btn btn-sm min-h-[44px]" :aria-label="t('world.map.zoomIn')" @click="zoomBy(1.2)">＋</button>
      <button type="button" class="btn btn-sm min-h-[44px]" :aria-label="t('world.map.zoomOut')" @click="zoomBy(0.8)">－</button>
      <button type="button" class="btn btn-sm min-h-[44px]" @click="fit">{{ t('passage.graph.fit') }}</button>
    </div>
    <p class="px-2 text-xs opacity-70 shrink-0">{{ t('passage.graph.hint') }}</p>
    <p v-if="passages.length > MAX_NODES" class="px-2 text-xs text-warning shrink-0">{{ t('passage.graph.tooMany', { count: passages.length, max: MAX_NODES }) }}</p>

    <div class="flex-1 min-h-[260px] px-2 pb-2">
      <svg
        ref="svg"
        class="w-full h-full min-h-[260px] border border-base-300 rounded bg-base-100 touch-none select-none"
        role="application"
        :aria-label="t('passage.graph.title')"
        @pointerdown="onBackgroundDown"
        @pointermove="onPointerMove"
        @pointerup="onPointerUp"
        @pointercancel="onPointerUp"
        @wheel="onWheel"
      >
        <g :transform="'translate(' + offsetX + ' ' + offsetY + ') scale(' + scale + ')'">
          <line v-for="edge in edges" :key="edge.key" :x1="edge.x1" :y1="edge.y1" :x2="edge.x2" :y2="edge.y2" class="stroke-base-300" stroke-width="2" />
          <g
            v-for="node in nodes"
            :key="node.pid"
            :transform="'translate(' + (node.x - NODE_WIDTH / 2) + ' ' + (node.y - NODE_HEIGHT / 2) + ')'"
            class="cursor-pointer"
            @pointerdown="onNodeDown($event, node)"
          >
            <rect :width="NODE_WIDTH" :height="NODE_HEIGHT" rx="8" stroke-width="2" class="fill-base-100" :stroke="node.hex || 'currentColor'" />
            <text :x="NODE_WIDTH / 2" y="24" text-anchor="middle" class="fill-base-content text-[12px] font-medium">{{ truncate(node.name) }}</text>
            <text v-if="node.start" :x="NODE_WIDTH / 2" y="42" text-anchor="middle" class="fill-base-content/60 text-[10px]">{{ t('passage.start') }}</text>
            <circle v-if="node.broken" :cx="NODE_WIDTH - 12" :cy="12" r="5" class="fill-error" />
          </g>
        </g>
      </svg>
    </div>
  </div>
</template>