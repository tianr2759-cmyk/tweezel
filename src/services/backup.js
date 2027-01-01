// 备份文件的下载。

import { downloadText, buildFilename } from './download.js'

export function downloadAllStories(stories) {
  downloadText(buildFilename('TweezeL Backup', 'tweezeldata'), JSON.stringify(stories))
}

export function downloadStory(story) {
  downloadText(buildFilename(story.title, 'tweezeldata'), JSON.stringify(story))
}
