// 原版 TweezeL v1.5.1 的算法，逐字摘自源码，仅用作"无退化"的对照基准。
// 来源：src/App.vue（cleaningStoryFormats）、src/views/PlayStory.vue（createTheStory）、
//       src/views/GlobalSettingStory.vue（downloadAsTwee）。

export function cleaningStoryFormats(data) {
  let result = {}
  if (data.split(`"setup": function(){`).length > 1) {
    result = data.split(`"setup": function(){`)[0].slice(0, -1) + '}'
    result = result.slice(19)
    result = JSON.parse(result)
  } else {
    result = data.substring(data.length - 1) == ";" ? data.slice(0, -2) : data.slice(0, -1)
    result = result.slice(19)
    result = JSON.parse(result)
  }
  return result
}

export function originalCreateTheStory(story, data, tweezelVersion) {
  let passageDataNya = ""
  let passageDataNyaTmp = ""
  for (let i = 0; i < story.passage.length; i++) {
    let dataTmp = story.passage[i].data
    let findImagePath = dataTmp.match(/%img%[\s\S]*?%/gi)
    if (findImagePath && findImagePath.length > 0) {
      findImagePath.map((e) => {
        let oldSrc = e.split("%img%").join("").slice(0, -1).trim()
        const found = story.imageList.find(image => image.name.trim() == oldSrc)
        if (found) {
          dataTmp = dataTmp.replace(e, found.src)
        }
      })
    }
    let dataTmpHtmlSafe = dataTmp
      .replace(/&/g, "&amp;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&apos;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
    passageDataNyaTmp =
      '<tw-passagedata pid="' +
      story.passage[i].pid +
      '" name="' +
      story.passage[i].name +
      '" tags="' +
      story.passage[i].tags +
      '" position="100,100" size="100,100">' +
      dataTmpHtmlSafe +
      "</tw-passagedata>"
    passageDataNya = passageDataNya + passageDataNyaTmp
    passageDataNya =
      '<tw-storydata name="' +
      story.title +
      '" startnode="' +
      story.startNode +
      '" creator="TweezeL" creator-version="' +
      tweezelVersion +
      '" ifid="' +
      story.ifid +
      '" zoom="1" format="' +
      data.name +
      '" format-version="' +
      data.version +
      '" options="" hidden><style role="stylesheet" id="twine-user-stylesheet" type="text/twine-css">' +
      story.userStyle +
      '</style><script role="script" id="twine-user-script" type="text/twine-javascript">' +
      story.userScript +
      "<\/script>" +
      passageDataNya +
      "</tw-storydata>"
  }
  return data.source
    .replace(/{{STORY_NAME}}/g, story.title)
    .replace(/{{STORY_DATA}}/g, passageDataNya)
}

export function originalDownloadAsTwee(storyData, storyName, storyVersion) {
  let theXPos = 0
  let theYPos = 0
  let theTwee = ''
  let storyIfid = storyData.ifid
  let storyStart = storyData.passage.filter((onePassage) =>
    onePassage.pid.toLowerCase().replace(/\s+/g, '').includes(storyData.startNode.toLowerCase().replace(/\s+/g, ''))
  )[0].name
  theTwee += `:: StoryTitle\n${storyData.title}\n\n\n`
  theTwee += `:: StoryData\n{\n  "ifid": "${storyIfid}",\n  "format": "${storyName}",\n  "format-version": "${storyVersion}",\n  "start": "${storyStart}",\n  "zoom": 1\n}\n\n\n`
  storyData.passage.forEach(onePassage => {
    let dataTmp = onePassage.data
    let findImagePath = dataTmp.match(/%img%[\s\S]*?%/gi)
    if (findImagePath && findImagePath.length > 0) {
      findImagePath.map((e) => {
        let oldSrc = e.split("%img%").join("").slice(0, -1).trim()
        const found = storyData.imageList.find(image => image.name.trim() == oldSrc)
        if (found) {
          dataTmp = dataTmp.replace(e, found.src)
        }
      })
    }
    theTwee += `:: ${onePassage.name} ${onePassage.tags && onePassage.tags.length > 0 ? ' [' + onePassage.tags + '] ' : ''}{"position":"${theXPos},${theYPos}","size":"100,100"}\n${dataTmp}\n\n\n`
    if (theXPos == 2000) {
      theXPos = 0
      theYPos += 100
    } else {
      theXPos += 100
    }
  })
  theTwee += `:: StoryScript [script]\n${storyData.userScript}\n\n\n`
  theTwee += `:: StoryStylesheet [stylesheet]\n${storyData.userStyle}\n\n\n`
  return theTwee
}
