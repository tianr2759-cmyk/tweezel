// 全局提示。所有视图共用一个 toaster，消息文本由调用方翻译后传入。

import { createToaster } from '@meforma/vue-toaster'

export const toast = createToaster({
  position: 'top',
  duration: 2500,
  dismissible: true
})
