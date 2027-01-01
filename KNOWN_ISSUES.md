# 已知问题与技术限制

## P0 范围内的限制

1. **未在真实设备上验证。** 所有浏览器测试都在桌面 Chrome 的手机视口模拟下完成，没有在真实 Android 手机、真实中文输入法、Safari、Firefox 或 iOS 上验证。组合输入只用 Chrome DevTools 协议模拟。
2. **段落列表没有虚拟化。** 2000 个段落的列表在桌面 Chrome 上打开约 2.2 秒，手机上会更慢。计划在 P3 的段落管理中处理。
3. **每次保存写入整份工程。** 2000 段、约 100 万字符时序列化约 1.09 MB，主线程耗时约 6 毫秒（桌面）。更大的工程或更慢的手机可能需要按段落增量保存。
4. **预览与编辑器同源。** 游戏的 iframe 使用 `srcdoc`，与编辑器同源，作者脚本可以访问编辑器的 localStorage 与 IndexedDB。工程数据已不在 localStorage，但脚本仍可能删除 IndexedDB。调试隔离计划在 P4 处理。
5. **新旧版本混用。** 在同一来源下，新版本保存过数据之后，原版里做的修改不会被新版本看到；旧数据仍保留在 localStorage 中。重新打开原版可以看到并导出。
6. **历史版本依赖 IndexedDB。** IndexedDB 不可用时自动保存回退到 localStorage，但历史版本不可用。
7. **设置器链接会被报告为断链。** `[[a][b]]` 形式按原版规则取整段作为目标，通常找不到对应段落。判定规则未改动。
8. **Twee 导入按规范把行首的 `::` 当作段落头。** 段落正文中以 `::` 开头的行会被切成新段落。
9. **不支持导入 Twine HTML**，只支持导出。
10. **Harlowe 1 使用 2.1.0 引擎**，这是原版的行为，没有 Harlowe 1.2.4 的格式文件。
11. **图片以 Base64 存入工程**，会显著增大工程体积。
12. **软键盘适配依赖 `visualViewport`**。`interactive-widget=resizes-content` 只有 Chrome Android 108 及以上支持；其他浏览器只依赖 `visualViewport`。
13. **Harlowe 的许可证全文未随包分发**。上游目录没有附带，只在 `NOTICE.md` 中注明为 Zlib。

## 原版遗留

- 原版的 `npm run lint` 脚本失效（未安装 `@vue/cli-plugin-eslint`），已改为直接调用 eslint。
- 原版状态库中 `isWrap`、`maxStorage`、`currentStorage`、`playedStory`、`group` 等字段已无用途，新版本不再使用。
