// 运行：npm run test:unit
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { STORY_FORMATS, parseFormatSource, formatUrl, getFormatDef } from '../../src/services/storyFormats.js'
import { cleaningStoryFormats } from './helpers/original.js'

const BASE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../public/story-formats')

test('内置格式目录与磁盘文件一一对应', () => {
  const dirs = fs.readdirSync(BASE, { withFileTypes: true }).filter((d) => d.isDirectory() && d.name !== 'licenses').map((d) => d.name).sort()
  assert.deepEqual([...new Set(STORY_FORMATS.map((f) => f.dir))].sort(), dirs)
  assert.equal(STORY_FORMATS.length, 8)
  assert.deepEqual(STORY_FORMATS.map((f) => f.val), ['chapbook-2', 'chapbook-1', 'harlowe-3', 'harlowe-2', 'harlowe-1', 'snowman-2', 'snowman-1', 'sugarcube-2'])
  assert.equal(getFormatDef('sugarcube-2').dir, 'sugarcube-2.37.3')
  assert.equal(getFormatDef('nope'), null)
})

test('每个格式文件的解析结果与原版完全一致', () => {
  for (const def of STORY_FORMATS) {
    const text = fs.readFileSync(path.join(BASE, def.dir, 'format.js'), 'utf8')
    const mine = parseFormatSource(text)
    const original = cleaningStoryFormats(text)
    assert.deepEqual(mine, original, def.dir)
    assert.equal(typeof mine.name, 'string')
    assert.equal(typeof mine.version, 'string')
    assert.ok(mine.source.includes('{{STORY_DATA}}'), def.dir + ' 缺少 STORY_DATA 占位符')
    assert.ok(mine.source.includes('{{STORY_NAME}}'), def.dir + ' 缺少 STORY_NAME 占位符')
  }
})

test('格式版本与原版固定版本一致', () => {
  const expected = {
    'chapbook-2.2.0': '2.2.0', 'chapbook-1.2.3': '1.2.3', 'harlowe-3.3.9': '3.3.9', 'harlowe-2.1.0': '2.1.0',
    'snowman-2.0.2': '2.0.2', 'snowman-1.4.0': '1.4.0', 'sugarcube-2.37.3': '2.37.3'
  }
  for (const [dir, version] of Object.entries(expected)) {
    const parsed = parseFormatSource(fs.readFileSync(path.join(BASE, dir, 'format.js'), 'utf8'))
    assert.equal(parsed.version, version, dir)
  }
})

test('parseFormatSource 容忍结尾空白并拒绝无法识别的内容', () => {
  const text = 'window.storyFormat({"name":"X","version":"1","source":"<p>{{STORY_NAME}}</p>{{STORY_DATA}}"});\n\n'
  assert.equal(parseFormatSource(text).name, 'X')
  assert.equal(parseFormatSource('\uFEFF' + text).version, '1')
  assert.throws(() => parseFormatSource('not a format'))
  assert.throws(() => parseFormatSource(42))
})

test('formatUrl 拼接应用基础路径', () => {
  const def = getFormatDef('sugarcube-2')
  assert.equal(formatUrl(def, '/tweezel/'), '/tweezel/story-formats/sugarcube-2.37.3/format.js')
  assert.equal(formatUrl(def, '/tweezel'), '/tweezel/story-formats/sugarcube-2.37.3/format.js')
  assert.equal(formatUrl(def, '/'), '/story-formats/sugarcube-2.37.3/format.js')
})
