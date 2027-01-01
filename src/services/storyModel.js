// 故事（工程）数据模型的纯函数：创建、校验、规范化、编号分配。
// 不依赖 Vue 与 DOM，可直接在 Node 中做单元测试。

export const DEFAULT_USER_STYLE = '/* Design Your Styling In Here */'
export const DEFAULT_USER_SCRIPT = '// Type Your Own Javascript In Here'
export const DEFAULT_STORY_FORMAT = 'sugarcube-2'

export const DEFAULT_STARTER = {
  start: `This Is Your Start Passage.
Quick Tips.
To Add Link / Ways To Other Passage Use
[[about]] <- This Display "about", When Clicked Go To "about" Passage.
[[This Is About|about]] <- This Display "This Is About", When Clicked Go To "about" Passage.`,
  about: `This Is Your About Passage
Try To Link From Here To "start" Just Use Like In The [[start]] Passage.
Beware Of Passage Link That Leads To Nowhere !. Like This -> [[pit]] Or [[Go To Pit|pit]].
To Fix That, Try To Add A New Passage And Name It "pit".`
}

const isPlainObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)
const asId = (v) => (typeof v === 'string' || typeof v === 'number') && String(v).length > 0 ? String(v) : null
const asString = (v, fallback = '') => (typeof v === 'string' ? v : fallback)

function defaultRandomByte() {
  return crypto.getRandomValues(new Uint8Array(1))[0]
}

// 与原版一致：大写 UUID v4。
export function generateIfid(randomByte = defaultRandomByte) {
  const uuid = ([1e7] + -1e3 + -4e3 + -8e3 + -1e11).replace(/[018]/g, (c) =>
    (c ^ (randomByte() & (15 >> (c / 4)))).toString(16)
  )
  return uuid.toUpperCase()
}

export function createStory(title, starter = DEFAULT_STARTER) {
  return {
    title,
    ifid: generateIfid(),
    startNode: '1',
    userStyle: DEFAULT_USER_STYLE,
    userScript: DEFAULT_USER_SCRIPT,
    storyformats: DEFAULT_STORY_FORMAT,
    imageList: [],
    customFormatUrl: '',
    passage: [
      { name: 'start', pid: '1', tags: '', data: starter.start },
      { name: 'about', pid: '2', tags: '', data: starter.about }
    ]
  }
}

// 找到最小未使用的正整数编号（与原版"找第一个空缺"的规则等价）。
export function nextPid(passages) {
  const used = new Set((passages || []).map((p) => String(p.pid)))
  let n = 1
  while (used.has(String(n))) n++
  return String(n)
}

export function nextImageId(images) {
  const used = new Set((images || []).map((i) => String(i.id)))
  let n = 1
  while (used.has(String(n))) n++
  return String(n)
}

// 结构校验。errors 为 [{ code, index? }]，由界面层翻译成提示。
// 只把会导致编辑器无法正常工作的问题视为错误；可运行但有隐患的情况记为 warnings。
export function validateStory(raw) {
  const errors = []
  const warnings = []
  if (!isPlainObject(raw)) return { ok: false, errors: [{ code: 'not_object' }], warnings }
  if (typeof raw.title !== 'string' || raw.title.length === 0) errors.push({ code: 'title' })
  if (asId(raw.ifid) === null) errors.push({ code: 'ifid' })
  const start = asId(raw.startNode)
  if (start === null) errors.push({ code: 'startNode' })
  if (!Array.isArray(raw.passage)) {
    errors.push({ code: 'passage' })
  } else {
    const pids = new Set()
    const names = new Set()
    raw.passage.forEach((p, index) => {
      if (!isPlainObject(p)) {
        errors.push({ code: 'passage_item', index })
        return
      }
      if (typeof p.name !== 'string' || p.name.length === 0) {
        errors.push({ code: 'passage_name', index })
      } else if (names.has(p.name)) {
        errors.push({ code: 'passage_name_duplicate', index })
      } else {
        names.add(p.name)
      }
      const pid = asId(p.pid)
      if (pid === null) {
        errors.push({ code: 'passage_pid', index })
      } else if (pids.has(pid)) {
        errors.push({ code: 'passage_pid_duplicate', index })
      } else {
        pids.add(pid)
      }
      if (p.data !== undefined && p.data !== null && typeof p.data !== 'string') {
        errors.push({ code: 'passage_data', index })
      }
    })
    if (start !== null && !pids.has(start)) warnings.push({ code: 'startNode_missing' })
  }
  return { ok: errors.length === 0, errors, warnings }
}

// 在校验通过后补齐可选字段。保留作者自定义的未知字段，不改写已有内容。
export function normalizeStory(raw) {
  return {
    ...raw,
    title: raw.title,
    ifid: String(raw.ifid),
    startNode: String(raw.startNode),
    userStyle: asString(raw.userStyle),
    userScript: asString(raw.userScript),
    storyformats: asString(raw.storyformats) || DEFAULT_STORY_FORMAT,
    customFormatUrl: asString(raw.customFormatUrl),
    imageList: Array.isArray(raw.imageList)
      ? raw.imageList.filter(isPlainObject).map((img) => ({
        ...img,
        id: String(img.id),
        name: asString(img.name),
        src: asString(img.src)
      }))
      : [],
    passage: raw.passage.map((p) => ({
      ...p,
      pid: String(p.pid),
      name: p.name,
      data: asString(p.data),
      tags: asString(p.tags)
    }))
  }
}

// 宽松修复：用于读取旧版本地数据。无法修复的对象返回 null，并统计被跳过的条目。
// 原则是尽量保留原数据，只补齐缺失字段、丢弃必然导致冲突的重复项。
export function repairStory(raw) {
  const report = { skipped: 0, droppedPassages: 0 }
  if (!isPlainObject(raw) || asId(raw.ifid) === null || !Array.isArray(raw.passage)) {
    report.skipped = 1
    return { story: null, report }
  }
  const pids = new Set()
  const names = new Set()
  const passage = []
  for (const p of raw.passage) {
    const pid = isPlainObject(p) ? asId(p.pid) : null
    const name = isPlainObject(p) && typeof p.name === 'string' ? p.name : ''
    if (pid === null || name.length === 0 || pids.has(pid) || names.has(name)) {
      report.droppedPassages++
      continue
    }
    pids.add(pid)
    names.add(name)
    passage.push({ ...p, pid, name, data: asString(p.data), tags: asString(p.tags) })
  }
  const story = {
    ...raw,
    title: asString(raw.title, 'Untitled'),
    ifid: String(raw.ifid),
    startNode: asString(raw.startNode),
    userStyle: asString(raw.userStyle),
    userScript: asString(raw.userScript),
    storyformats: asString(raw.storyformats) || DEFAULT_STORY_FORMAT,
    customFormatUrl: asString(raw.customFormatUrl),
    imageList: Array.isArray(raw.imageList)
      ? raw.imageList.filter(isPlainObject).map((img) => ({ ...img, id: String(img.id), name: asString(img.name), src: asString(img.src) }))
      : [],
    passage
  }
  if (!pids.has(story.startNode) && passage.length > 0) story.startNode = passage[0].pid
  return { story, report }
}
