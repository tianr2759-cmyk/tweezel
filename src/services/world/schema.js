// 世界资料表单的字段描述。界面按这里的描述渲染输入控件，不保存第二份数据。
// type: text | textarea | checkbox | select | tags | ref（单选）| refs（多选）

import { ATTRIBUTE_KINDS, EVENT_KINDS, LINK_KINDS, QUEST_TYPES } from './model.js'

const NAME = { key: 'name', type: 'text', labelKey: 'world.f.name' }
const KEY = { key: 'key', type: 'text', labelKey: 'world.f.key' }
const NOTES = { key: 'notes', type: 'textarea', labelKey: 'world.f.notes' }

const questTypeOptions = () => QUEST_TYPES.map((value) => ({ value, labelKey: 'world.type.' + value }))
const attributeKindOptions = () => ATTRIBUTE_KINDS.map((value) => ({ value, labelKey: 'world.kind.' + value }))
const eventKindOptions = () => EVENT_KINDS.map((value) => ({ value, labelKey: 'world.eventKind.' + value }))
export const linkKindOptions = () => LINK_KINDS.map((value) => ({ value, labelKey: 'world.link.' + value }))

export const ENTITY_SCHEMAS = {
  locations: {
    labelKey: 'world.tabLocations',
    fields: [
      NAME,
      KEY,
      { key: 'parentId', type: 'ref', target: 'locations', labelKey: 'world.f.parent' },
      { key: 'important', type: 'checkbox', labelKey: 'world.f.important' },
      { key: 'tags', type: 'tags', labelKey: 'world.f.tags' },
      { key: 'description', type: 'textarea', labelKey: 'world.f.description' },
      { key: 'npcIds', type: 'refs', target: 'npcs', labelKey: 'world.f.npcs' },
      { key: 'questIds', type: 'refs', target: 'quests', labelKey: 'world.f.quests' },
      NOTES
    ]
  },
  npcs: {
    labelKey: 'world.tabNpcs',
    fields: [
      NAME,
      KEY,
      { key: 'role', type: 'text', labelKey: 'world.f.role' },
      { key: 'faction', type: 'text', labelKey: 'world.f.faction' },
      { key: 'job', type: 'text', labelKey: 'world.f.job' },
      { key: 'locationId', type: 'ref', target: 'locations', labelKey: 'world.f.location' },
      { key: 'background', type: 'textarea', labelKey: 'world.f.background' },
      { key: 'traits', type: 'textarea', labelKey: 'world.f.traits' },
      { key: 'schedule', type: 'textarea', labelKey: 'world.f.schedule' },
      { key: 'businessHours', type: 'text', labelKey: 'world.f.businessHours' },
      { key: 'relatedNpcIds', type: 'refs', target: 'npcs', labelKey: 'world.f.relatedNpcs' },
      { key: 'questIds', type: 'refs', target: 'quests', labelKey: 'world.f.quests' },
      NOTES
    ]
  },
  attributes: {
    labelKey: 'world.tabAttributes',
    fields: [
      NAME,
      KEY,
      { key: 'kind', type: 'select', options: attributeKindOptions(), labelKey: 'world.f.kind' },
      { key: 'variable', type: 'text', labelKey: 'world.f.variable' },
      { key: 'description', type: 'textarea', labelKey: 'world.f.description' },
      { key: 'initial', type: 'text', labelKey: 'world.f.initial' },
      { key: 'min', type: 'text', labelKey: 'world.f.min' },
      { key: 'max', type: 'text', labelKey: 'world.f.max' },
      { key: 'growth', type: 'textarea', labelKey: 'world.f.growth' },
      NOTES
    ]
  },
  quests: {
    labelKey: 'world.tabQuests',
    fields: [
      NAME,
      KEY,
      { key: 'type', type: 'select', options: questTypeOptions(), labelKey: 'world.f.type' },
      { key: 'stateVariable', type: 'text', labelKey: 'world.f.stateVariable' },
      { key: 'prerequisites', type: 'textarea', labelKey: 'world.f.prerequisites' },
      { key: 'failConditions', type: 'textarea', labelKey: 'world.f.failConditions' },
      { key: 'timeLimit', type: 'text', labelKey: 'world.f.timeLimit' },
      { key: 'npcIds', type: 'refs', target: 'npcs', labelKey: 'world.f.npcs' },
      { key: 'locationIds', type: 'refs', target: 'locations', labelKey: 'world.f.locations' },
      NOTES
    ]
  },
  items: {
    labelKey: 'world.tabItems',
    fields: [
      NAME,
      KEY,
      { key: 'description', type: 'textarea', labelKey: 'world.f.description' },
      { key: 'category', type: 'text', labelKey: 'world.f.itemCategory' },
      { key: 'price', type: 'text', labelKey: 'world.f.itemPrice' },
      { key: 'weight', type: 'text', labelKey: 'world.f.itemWeight' },
      { key: 'rarity', type: 'text', labelKey: 'world.f.itemRarity' },
      NOTES
    ]
  },
  factions: {
    labelKey: 'world.tabFactions',
    fields: [
      NAME,
      KEY,
      { key: 'description', type: 'textarea', labelKey: 'world.f.description' },
      NOTES
    ]
  },
  worldStates: {
    labelKey: 'world.tabWorldStates',
    fields: [
      NAME,
      KEY,
      { key: 'variable', type: 'text', labelKey: 'world.f.variable' },
      { key: 'initial', type: 'text', labelKey: 'world.f.initial' },
      { key: 'description', type: 'textarea', labelKey: 'world.f.description' },
      NOTES
    ]
  },
  events: {
    labelKey: 'world.tabEvents',
    fields: [
      NAME,
      KEY,
      { key: 'kind', type: 'select', options: eventKindOptions(), labelKey: 'world.f.eventKind' },
      { key: 'trigger', type: 'textarea', labelKey: 'world.f.trigger' },
      { key: 'timeCondition', type: 'text', labelKey: 'world.f.timeCondition' },
      { key: 'locationCondition', type: 'text', labelKey: 'world.f.locationCondition' },
      { key: 'npcCondition', type: 'text', labelKey: 'world.f.npcCondition' },
      { key: 'prerequisiteIds', type: 'refs', target: 'events', labelKey: 'world.f.prerequisiteEvents' },
      { key: 'effects', type: 'textarea', labelKey: 'world.f.effects' },
      { key: 'locationIds', type: 'refs', target: 'locations', labelKey: 'world.f.locations' },
      { key: 'npcIds', type: 'refs', target: 'npcs', labelKey: 'world.f.npcs' },
      NOTES
    ]
  }
}

export const COLLECTION_TABS = ['locations', 'npcs', 'attributes', 'quests', 'items', 'factions', 'worldStates', 'events']