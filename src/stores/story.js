// 工程数据仓库。只保存故事（工程）本身；设置在 stores/settings.js，故事格式在 stores/formats.js。
// 持久化由 services/storage 负责（防抖自动保存），因此这里不再使用同步的整库持久化。

import { defineStore } from 'pinia'

export const storyData = defineStore('story', {
  id: 'story',
  state: () => ({
    story: [],
    playState: 'play'
  }),
  actions: {
    indexOfIfid(ifid) {
      return this.story.findIndex((s) => s.ifid === ifid)
    },
    replaceAll(stories) {
      this.story = stories
    }
  }
})
