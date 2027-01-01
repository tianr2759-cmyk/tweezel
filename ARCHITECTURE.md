# 架构

本文记录 P0 完成后的实际结构。原则：优先复用原项目结构，不为远期功能提前重构。

## 1. 分层

```
编辑器界面层            src/views、src/components
创作工具与工程管理层     （P1 起：模板、检定生成器、世界资料等，尚未实现）
源代码编辑与分析层      src/components/CodeEditor.vue、src/services/linkAnalysis.js、src/services/twee.js
故事数据与编译层        src/services/storyModel.js、gameBuilder.js、storyFormats.js、images.js
存储、备份与同步层      src/services/storage、autosave.js、history.js、importExport.js、backup.js、download.js
```

依赖方向自上而下。编译层与存储层的核心逻辑是不依赖 Vue 和 DOM 的纯函数，可以直接在 Node 中测试。

## 2. 模块

| 路径 | 职责 |
| --- | --- |
| `src/main.js` | 创建应用、Pinia、路由、i18n；按设置决定语言；启动视口跟踪 |
| `src/App.vue` | 启动流程（读取存储、必要时迁移）、全局错误界面、保存失败提示、安装提示 |
| `src/router/index.js` | 路由（原版结构，未改动） |
| `src/stores/story.js` | 工程数据（`story` 数组）与运行/导出状态；不再同步持久化 |
| `src/stores/settings.js` | 界面与编辑器设置；持久化到 localStorage `tweezel-settings` |
| `src/stores/formats.js` | 故事格式的按需加载与缓存（不持久化） |
| `src/services/session.js` | 会话状态：是否就绪、自动保存与历史版本的入口 |
| `src/services/storage/index.js` | 工程持久化、旧数据迁移、回退、历史版本（后端可注入） |
| `src/services/storage/idb.js` | IndexedDB 封装：对象仓库 `kv` 与 `snapshots` |
| `src/services/storage/browser.js` | 浏览器环境下的存储实例与占用估算 |
| `src/services/autosave.js` | 防抖自动保存、状态、失败分类 |
| `src/services/history.js` | 历史版本策略：自动、手动、操作前保护版本与恢复 |
| `src/services/importExport.js` | 备份与 Twee 文件的解析、校验、合并 |
| `src/services/storyModel.js` | 工程创建、校验、规范化、宽松修复、编号分配 |
| `src/services/twee.js` | Twee 解析与序列化 |
| `src/services/gameBuilder.js` | 编译为可独立运行的 HTML |
| `src/services/storyFormats.js` | 格式目录与 `format.js` 解析 |
| `src/services/linkAnalysis.js` | 段落链接的静态分析（断链检测） |
| `src/services/messages.js`、`text.js`、`download.js`、`backup.js`、`toast.js` | 提示文本、文本工具、下载、备份、提示条 |
| `src/composables/viewport.js` | 视口高度跟踪（软键盘适配） |
| `src/composables/confirm.js` | 全局确认弹窗 |
| `src/composables/install.js` | PWA 安装提示 |
| `src/i18n/` | vue-i18n 实例、简体中文与英文文案 |
| `src/components/AppNavbar.vue`、`SaveStatus.vue` | 顶栏与保存状态 |
| `src/components/CodeEditor.vue` | CodeMirror 封装：换行、字号、行高、字体、行号、明暗主题 |
| `src/components/EditorSettings.vue`、`HistoryPanel.vue`、`ConfirmDialog.vue` | 编辑器显示设置、历史版本、确认弹窗 |
| `src/views/*` | 五个视图：工程列表、段落列表、段落编辑器、工程设置、运行与导出 |

## 3. 启动流程

1. `main.js` 创建 Pinia（带持久化插件）、路由、i18n，读取设置仓库并决定界面语言。
2. `App.vue` 的 `bootstrap()` 调用 `projectStorage.init()`：
   - 打开 IndexedDB；读取 `projects` 记录。
   - 没有记录但存在旧版 localStorage 数据时，迁移到 IndexedDB，读回校验后才算成功。
   - IndexedDB 不可用时回退到 localStorage。
3. 把工程写入 `story` 仓库；首次运行时把旧版设置并入设置仓库。
4. 创建历史版本管理器与自动保存控制器，`session.ready = true`，渲染路由。

读取完成前只显示加载界面，因此视图不会在数据就绪前访问工程。读取失败时显示错误界面，可重试、下载原始数据或重置存储。

## 4. 保存流程

```
界面改动 → session.touch() → 防抖 500ms → flush()
  → JSON.stringify({ story }) → 与上次已保存内容比较
  → 不同：写入 IndexedDB（单条记录）→ 更新状态 → 检查是否需要创建自动版本
  → 相同：不写入
```

- 写入只读状态库，从不写回，因此不会重置编辑器或打断组合输入。
- 页面隐藏、卸载、关闭时立即检查一次。
- 用户近期有操作时每 10 秒兜底检查一次：即使某处漏掉了 `touch()`，最多延迟一个周期。
- 保存失败时进入错误状态，界面显示原因、重试与导出备份入口。

## 5. 存储结构

IndexedDB 数据库 `tweezel`（版本 1）：

| 对象仓库 | 记录 | 说明 |
| --- | --- | --- |
| `kv` | `{ key: 'projects', version, updatedAt, data }` | `data` 是 `{"story":[...]}` 的 JSON 字符串 |
| `snapshots` | `{ id, ifid, title, type, label, createdAt, passageCount, bytes, data }` | `type` 为 `auto`、`manual`、`safety`；按 `ifid` 建索引 |

历史版本保留上限（每个工程、每种类型）：自动 15、手动 30、操作前保护 10。

旧版数据：localStorage 键 `story`（原版完整状态）。迁移后原样保留、不再读取，作为回滚与兜底。回退模式下写入同一键，形状为 `{"story":[...]}`，原版也能读取。

## 6. 关键设计决定

1. **工程数据放在 IndexedDB。** 原版把整个状态库（含故事格式源码）同步写入 localStorage：容量上限约 5 MB、每次输入都写、无法保存历史版本。IndexedDB 容量大、写入异步，并能保存历史版本。迁移保留旧数据并可回滚。
2. **显式标记改动，而不是深度监听。** 实测深度监听使每次输入都遍历整个工程：2000 段时 27.4 ms/字，改为显式标记后 4.5 ms/字。
3. **故事格式随应用分发。** 原版运行时从 `raw.githubusercontent.com` 拉取，中国大陆不可达，目标用户无法预览和导出。格式文件与版本不变，来源与校验见 `COMPATIBILITY.md`。
4. **原始 Twee、JavaScript、CSS 是唯一真实来源。** 断链检测等分析结果是只读派生数据，不写入工程；历史版本、设置等编辑器数据不进入导出的游戏。
5. **保留 `vue-codemirror`。** 扩展数组只在相关设置变化时重建；字号、行高、字体通过 CSS 变量作用；不再向编辑器传入每次渲染都会新建的 `style` 对象。
6. **导出为标准 Twine 结构。** 原版在循环内反复包裹整段数据，N 个段落产生 N 层嵌套；现在只有一层 `<tw-storydata>`，已用全部 8 个格式实际运行验证。
7. **视口高度取实际可见高度。** 软键盘弹出时根容器收缩，编辑区与工具栏不被遮挡。

## 7. 尚未实现

按 `PROJECT_PLAN.md` 的阶段继续：P1 快捷输入与代码生成、P2 地区型 RPG 工程管理、P3 大型工程分析、P4 测试与调试、P5 跨设备与离线。P4 的调试隔离需要处理预览 iframe 与编辑器同源的问题，见 `KNOWN_ISSUES.md`。
