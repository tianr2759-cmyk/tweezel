// 生成验收测试工程（确定性输出，可重复生成）。
// 用法：node tests/fixtures/generate.mjs      输出目录：tests/fixtures/out/
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), 'out')
fs.mkdirSync(OUT, { recursive: true })

let seed = 20270101
const rnd = () => {
  seed = (seed * 1664525 + 1013904223) >>> 0
  return seed / 4294967296
}
const pick = (list) => list[Math.floor(rnd() * list.length)]

const PLACES = ['黑鸦领', '中心城镇', '集市', '酒馆', '铁匠铺', '教堂', '北部村庄', '磨坊', '农舍', '谷仓', '领主城堡', '南部森林']
const PEOPLE = ['老铁匠', '酒馆老板娘', '守卫队长', '流浪商人', '采药人', '教堂牧师', '磨坊主', '年轻侍从', '猎户', '领主']
const SENTENCES = [
  '你推开吱呀作响的木门，屋内的喧闹声扑面而来。',
  '晨雾还没有散尽，远处的钟声悠悠传来。',
  '石板路被昨夜的雨打湿，映出灰白的天光。',
  '一个身影在街角一闪而过，只留下几片落叶。',
  '空气中弥漫着麦芽与柴火的气息。',
  '你把手按在剑柄上，慢慢打量四周。',
  '远处有人在低声交谈，偶尔传来几声笑。',
  '柜台后面的老人抬起眼皮，似乎在等你开口。',
  '风从山谷里吹来，带着松针和泥土的味道。',
  '天色渐暗，街道两旁的窗户陆续亮了起来。',
  '你在角落里找了个位置坐下，要了一杯麦酒。',
  '墙上的告示已经被雨水泡得发皱。'
]

function prose(length) {
  const parts = []
  let size = 0
  while (size < length) {
    const s = pick(SENTENCES)
    parts.push(s)
    size += s.length
  }
  return parts.join('')
}

function story(title, ifid, passages, extra = {}) {
  return {
    title,
    ifid,
    startNode: '1',
    userStyle: '/* Design Your Styling In Here */',
    userScript: '// Type Your Own Javascript In Here',
    storyformats: 'sugarcube-2',
    imageList: [],
    customFormatUrl: '',
    passage: passages.map((p, i) => ({ name: p.name, pid: String(i + 1), tags: p.tags || '', data: p.data })),
    ...extra
  }
}

const write = (name, data) => {
  const text = JSON.stringify(data)
  fs.writeFileSync(path.join(OUT, name + '.tweezeldata'), text)
  const chars = data.passage ? data.passage.reduce((n, p) => n + p.data.length, 0) : data.reduce((n, s) => n + s.passage.reduce((m, p) => m + p.data.length, 0), 0)
  const count = data.passage ? data.passage.length : data.reduce((n, s) => n + s.passage.length, 0)
  console.log(`${name}.tweezeldata  ${count} passages  ${chars} chars  ${(text.length / 1024).toFixed(0)} KB`)
}

// 1. 大量中文长文本的普通剧情
write('chinese-long', story('中文长文本', 'FIXTURE-CHINESE-LONG', [
  { name: 'start', data: prose(3000) + '\n\n[[集市]]' },
  { name: '集市', data: prose(2500) + '\n\n[[酒馆]]\n[[铁匠铺]]' },
  { name: '酒馆', data: prose(2500) + '\n\n[[start]]' },
  { name: '铁匠铺', data: prose(2500) + '\n\n[[start]]' }
]))

// 2. SugarCube 变量与条件判断
write('variables', story('变量与条件', 'FIXTURE-VARIABLES', [
  { name: 'start', data: '你站在集市中央。\n\n<<set $gold to 12>>\n<<set $strength to 7>>\n\n<<if $gold gte 10>>\n你的钱袋沉甸甸的。\n<<else>>\n你的钱袋空空如也。\n<</if>>\n\n[[铁匠铺]]\n[[酒馆]]' },
  { name: '铁匠铺', data: '<<set $sword to true>>\n<<if $strength gte 8>>\n铁匠递给你一把好剑。\n<<elseif $strength gte 5>>\n铁匠摇了摇头，只卖给你一把旧剑。\n<<else>>\n铁匠建议你先练练力气。\n<</if>>\n\n<<link "离开">><<goto "start">><</link>>' },
  { name: '酒馆', data: '<<set $gold -= 2>>\n你喝了一杯麦酒。\n\n<<if $sword>>\n酒馆里的人注意到你腰间的剑。\n<</if>>\n\n[[start]]' }
]))

// 3. 自定义 JavaScript 与 CSS
write('custom-js-css', story('自定义脚本与样式', 'FIXTURE-CUSTOM-JS-CSS', [
  { name: 'start', data: '自定义样式与脚本已生效。\n\n<span class="highlight">高亮文字</span>\n\n<<= window.greeting()>>\n\n[[下一页]]' },
  { name: '下一页', data: '计数器：<<= window.counter()>>\n\n[[start]]' }
], {
  userScript: 'window.greeting = function () { return "你好，来自自定义脚本！" }\nwindow.counter = (function () { var n = 0; return function () { return ++n } })()',
  userStyle: '.highlight { color: #f59e0b; font-weight: bold; }\nbody { letter-spacing: 0.02em; }'
}))

// 4. 多层嵌套检定（三层）与 5. AND / OR 复合检定
const CHECK_MACRO = `// 示例检定宏：2D6 + 属性，与目标难度比较，结果写入 $checks.<id>
Macro.add('check', {
  tags: ['failure', 'critical', 'fumble'],
  handler: function () {
    var attr = this.args[0], target = Number(this.args[1]), id = this.args[2]
    var stat = State.variables.stats && State.variables.stats[attr] || 0
    var roll = random(6) + random(6) + stat
    var success = roll >= target
    State.variables.checks = State.variables.checks || {}
    State.variables.checks[id] = { success: success, roll: roll }
    if (success) { this.createShadowWrapper(function () { this.write(this.payload[0].contents) }) }
    else { this.createShadowWrapper(function () { this.write(this.payload[1].contents) }) }
  }
})
setup.stats = { '感知': 2, '学识': 3, '力量': 1, '口才': 2 }
setup.checks = {}
`
write('nested-checks', story('嵌套检定', 'FIXTURE-NESTED-CHECKS', [
  { name: 'start', data: '你潜入城堡。\n\n<<check "感知" 9 "gate_01">>你发现守卫换岗的空隙。\n<<check "学识" 10 "gate_02">>你认出了门上的徽记，推门而入。\n<<failure>>徽记毫无意义，你只能硬闯。\n<<check "力量" 11 "gate_03">>你撞开了内门。\n<<failure>>内门纹丝不动，你只好退回。\n<</check>>\n<</check>>\n<<failure>>你什么也没发现，只能等待。\n<</check>>' },
  { name: 'end', data: '你进入了城堡。\n\n[[start]]' }
], { userScript: CHECK_MACRO }))

write('compound-checks', story('复合检定', 'FIXTURE-COMPOUND-CHECKS', [
  { name: 'start', data: '一艘科研舰的标志出现在你面前。\n\n<<check "感知" 11 "symbol_perception">><</check>>\n<<check "学识" 9 "symbol_knowledge">><</check>>\n\n<<if $checks.symbol_perception.success or $checks.symbol_knowledge.success>>\n你辨认出了科研舰的名称。\n<<else>>\n你无法辨认这个标志。\n<</if>>\n\n<<check "口才" 10 "talk_01">><</check>>\n<<check "力量" 10 "force_01">><</check>>\n\n<<if $checks.talk_01.success and $checks.force_01.success>>\n你既说服了守卫，又撞开了门。\n<<else>>\n你只完成了一半。\n<</if>>\n\n[[start]]' }
], { userScript: CHECK_MACRO }))

// 6. 地区型 RPG（人物、地点、任务、时间）
const REGION_SCRIPT = `// 示例：时间、任务与人物状态
setup.world = { day: 1, hour: 8 }
setup.quests = { 'missing_caravan': { stage: 0, solved: [] } }
Macro.add('advanceTime', {
  handler: function () { setup.world.hour += Number(this.args[0] || 0); while (setup.world.hour >= 24) { setup.world.hour -= 24; setup.world.day += 1 } }
})
Macro.add('addItem', {
  handler: function () { var id = this.args[0], n = Number(this.args[1] || 1); State.variables.bag = State.variables.bag || {}; State.variables.bag[id] = (State.variables.bag[id] || 0) + n }
})
`
write('region-rpg', story('黑鸦领', 'FIXTURE-REGION-RPG', [
  { name: 'start', tags: 'hub', data: '第 <<= setup.world.day>> 天，<<= setup.world.hour>> 点。\n\n你在黑鸦领的中心城镇。\n\n[[集市]]\n[[酒馆]]\n[[铁匠铺]]\n[[北部村庄]]\n[[领主城堡]]\n[[南部森林]]' },
  { name: '集市', tags: 'town', data: '集市上人来人往。\n\n<<if setup.world.hour gte 6 and setup.world.hour lt 18>>\n摊贩们正在叫卖。\n<<else>>\n摊位大多已经收摊。\n<</if>>\n\n<<advanceTime 30>>\n\n[[start]]' },
  { name: '酒馆', tags: 'town', data: '酒馆里灯火通明。\n\n<<if setup.quests.missing_caravan.stage is 0>>\n酒馆老板娘向你提起失踪的商队。\n<<set setup.quests.missing_caravan.stage to 1>>\n<</if>>\n\n<<advanceTime 60>>\n\n[[start]]' },
  { name: '铁匠铺', tags: 'town', data: '老铁匠正在打铁。\n\n<<addItem "iron_sword" 1>>\n你得到了一把铁剑。\n\n<<advanceTime 45>>\n\n[[start]]' },
  { name: '北部村庄', tags: 'village', data: '北部村庄一片宁静。\n\n[[磨坊]]\n[[农舍]]\n[[start]]' },
  { name: '磨坊', tags: 'village', data: '磨坊主正在检查水车。\n\n<<advanceTime 20>>\n\n[[北部村庄]]' },
  { name: '农舍', tags: 'village', data: '农舍里传来孩子的笑声。\n\n<<advanceTime 20>>\n\n[[北部村庄]]' },
  { name: '领主城堡', tags: 'castle', data: '<<if setup.quests.missing_caravan.stage gte 2>>\n守卫队长允许你进入城堡。\n<<else>>\n守卫拦住了你："没有领主的手令，谁也不能进去。"\n<</if>>\n\n[[start]]' },
  { name: '南部森林', tags: 'forest', data: '南部森林树木参天。\n\n<<if setup.quests.missing_caravan.stage is 1>>\n你在林间发现了商队的踪迹。\n<<set setup.quests.missing_caravan.stage to 2>>\n<</if>>\n\n<<advanceTime 90>>\n\n[[start]]' }
], { userScript: REGION_SCRIPT }))

// 7. 500 个段落；8. 2000 个段落、约 100 万字符
function stress(count, minChars, ifid, title) {
  const passages = [{ name: 'start', data: `这是${title}的起点。\n\n` + Array.from({ length: 12 }, (_, i) => `[[第${i + 1}段]]`).join('  ') }]
  for (let i = 1; i < count; i++) {
    const next = i + 1 < count ? `[[第${i + 1}段]]` : '[[start]]'
    const body = prose(minChars) + `\n\n<<set $visited_${i} to true>>\n<<if $visited_${i}>>\n你记得来过这里。\n<</if>>\n\n` + next
    passages.push({ name: `第${i}段`, data: body })
  }
  return story(title, ifid, passages)
}
write('stress-500', stress(500, 300, 'FIXTURE-STRESS-500', '压力测试 500'))
write('stress-2000', stress(2000, 400, 'FIXTURE-STRESS-2000', '压力测试 2000'))

// 9. 原版 TweezeL 导出的形状：段落可能没有 tags，带 error 字段；整包为工程数组
const legacyStory = {
  title: '原版兼容工程',
  ifid: 'FIXTURE-LEGACY-ORIGINAL',
  startNode: '1',
  userStyle: '/* Design Your Styling In Here */',
  userScript: '// Type Your Own Javascript In Here',
  storyformats: 'sugarcube-2',
  imageList: [],
  customFormatUrl: '',
  passage: [
    { name: 'start', pid: '1', data: 'This Is Your Start Passage.\n[[about]]', error: [] },
    { name: 'about', pid: '2', data: 'This Is Your About Passage\n[[start]] [[pit]]', error: ['pit'] },
    { name: 'pit', pid: '3', data: 'The Pit.', error: [] }
  ]
}
write('legacy-original', legacyStory)
write('legacy-original-all', [legacyStory])

// 10. 其他故事格式的回归工程
write('other-formats', [
  story('Harlowe 3', 'FIXTURE-HARLOWE-3', [
    { name: 'start', data: '(set: $name to "旅人")\n你好，$name。\n\n[[酒馆]]' },
    { name: '酒馆', data: '(if: $name is "旅人")[酒馆里很热闹。](else:)[酒馆里空无一人。]\n\n[[start]]' }
  ], { storyformats: 'harlowe-3' }),
  story('Chapbook 2', 'FIXTURE-CHAPBOOK-2', [
    { name: 'start', data: '你好，{name}。\n\n[[酒馆]]' },
    { name: '酒馆', data: '酒馆里很热闹。\n\n[[start]]' }
  ], { storyformats: 'chapbook-2' }),
  story('Snowman 2', 'FIXTURE-SNOWMAN-2', [
    { name: 'start', data: '<%= window.snowmanGreeting %>\n\n[[酒馆]]' },
    { name: '酒馆', data: '酒馆里很热闹。\n\n[[start]]' }
  ], { storyformats: 'snowman-2', userScript: 'window.snowmanGreeting = "你好，雪人。"' })
])
