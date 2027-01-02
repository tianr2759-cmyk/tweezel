# 架构

本文记录 P0 完成后的实际结构。原则：优先复用原项目结构，不为远期功能提前重构。

## 1. 分层

```
编辑器界面层            src/views、src/components
创作工具与工程管理层     src/components/editor、src/services/snippets.js、checkGenerator.js、toolbar.js、editorActions.js（P1 已实现）；世界资料等从 P2 起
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
| `src/services/sugarCube.js` | SugarCube 文本的保守切分：标记、成对宏块、变量与宏名扫描 |
| `src/services/sugarCubeLanguage.js` | 代码模式使用的 CodeMirror 流式语言 |
| `src/services/editorActions.js` | 在光标处插入文本或片段、包裹选区、占位符跳转、撤销重做等 |
| `src/services/snippets.js` | 内置片段、常用宏、示例组件模板、模板占位符解析与填充 |
| `src/services/checkGenerator.js` | 检定代码生成：单个、嵌套、复合、编号检测、宏定义核对 |
| `src/services/toolbar.js` | 工具栏条目与配置规范化 |
| `src/components/editor/*` | 工具栏与六个快捷面板（链接、变量、条件、宏、模板、检定） |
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

## 7. 创作工具层（P1）

- 工具栏与面板只调用 `editorActions.js` 提供的函数，直接向 CodeMirror 派发事务；不经过 `v-model`，因此不会重置编辑器或打断组合输入。组合输入进行中（`view.composing`）所有动作都不执行。
- 代码片段使用 CodeMirror 自带的片段机制：占位符插入后处于选中状态，可通过工具栏的"上一个""下一个"或 Tab、Shift-Tab 跳转。包裹选区时把选中的文本嵌进模板，一次事务完成，可一步撤销。
- 剧情模式与代码模式共用同一个编辑器状态，切换只重配置扩展：剧情模式加可见行的装饰与宏块折叠，代码模式换成语法高亮、行号与折叠栏。
- 检定生成器与组件模板只生成普通 SugarCube 文本。宏名、参数格式、分支标签、结果表达式都是模板；面板会核对工程脚本里是否出现对应的宏定义，并明确标注哪些是模板假设。
- 工具栏配置、检定模板、模板库都存在设置仓库里，不进入工程数据，也不出现在导出的 Twee 或 HTML 中。

## 8. 工程管理层（P2 第一部分）

- 世界资料是工程对象上的一个字段 `story.world`（`src/services/world/model.js`），包含 `locations`、`npcs`、`attributes`、`quests` 四个集合；每条资料有内部编号、唯一标识、名称、备注、自定义字段与关联段落。
- 选择挂在工程对象上而不是单独存储：自动保存、历史版本、完整备份与导入导出都自然带上它，不需要第二套持久化；导出游戏与 Twee 的序列化只读取固定字段，因此编辑器资料不会进入游戏（有单元测试与浏览器测试覆盖）。
- 资料与段落通过段落编号关联。段落编号稳定，重命名段落不会破坏关联；段落被删除时由 `removePassageRefs` 清理。
- 界面直接读写 `story.world`（响应式对象），改动后调用 `session.touch()` 交给自动保存；不维护第二份数据，因此不会与工程数据冲突。
- 规范化是宽松的：补齐缺失字段、保留作者写入的未知字段、编号重复时保留数据只换编号；无法识别的条目丢弃。
- 删除资料时清理指向它的引用；删除地点不会连带删除下级地点，下级地点变为顶层。
- 引用分析（`src/services/world/analysis.js`）只做静态字符串匹配，结果是只读提示，不写入工程。
- 物品资料在同一个 `story.world` 里（`items` 集合与 `itemConfig`）。`itemConfig` 记录作者定义的自定义属性与导出设置；`src/services/world/itemsExport.js` 是纯函数，只在作者明确点击时生成 JSON、JavaScript 或 SugarCube 初始化语句，结果用于复制或下载，从不写入工程。
- 地区地图的数据仍然只有地点资料：位置（`map`）、相邻记录与通道类型。`src/services/world/map.js` 是纯函数（节点位置、连线按“地点对”合并、视图适应），`RegionMap.vue` 用 SVG 绘制并处理拖动与缩放；地图不表示叙事跳转，也不生成游戏内的地图逻辑。
- 时间与世界状态同样只是资料：`world.time` 记录作者自己的时间规则，`factions`、`worldStates`、`events` 三个集合记录势力关系、世界状态变量与事件资料；`src/services/world/eventTemplates.js` 把事件资料填进作者自定义的模板，结果只用于复制或下载。编辑器不引入统一的时间系统或世界模拟器。

## 9. 段落管理层（P3 第一部分）

- 段落的编辑器元数据只有两个字段：`group`（分组）与 `color`（颜色分类）。它们保存在段落对象上，随完整工程备份保留；导出游戏与 Twee 时不读取，因此游戏运行不依赖它们。
- `src/services/passageLinks.js` 是纯函数：解析可以安全改写的静态链接、生成重命名计划、执行重命名、查询入站与出站链接、找出孤立段落、复制段落。解析是保守的：设值器形式、多个竖线或箭头、注释里的内容一律跳过，宏与变量生成的链接不参与判断。
- 重命名分两步：`planRename` 只产出计划（不改数据），界面展示后由作者决定，`applyRename` 才写入；从后往前替换，保证同一段落里的多处链接偏移量不失效。
- 关系图（`PassageGraph.vue`）只画静态链接，按从起始段落出发的广度优先分层；与地区地图（空间关系）是两个概念，界面上有说明。
- 段落管理页与编辑器共用同一个重命名对话框（`RenameDialog.vue`），编辑器里输入的新名称会作为建议名称传入。
- 内部逻辑视图（`src/services/passageLogic.js` + `LogicView.vue`）是只读分析：复用 `sugarCube.js` 的词法扫描，把段落正文解析成条件、检定、选项与文本节点，每个节点带源码位置与行号；无法识别的宏与 JavaScript 只显示原始代码并标记限制。点击一行通过 `selectRange` 选中对应源码，不改写正文。
- 全局搜索与替换（`src/services/globalSearch.js` + `GlobalSearchPanel.vue`）按词法结构定位：纯文本、变量（含宏参数里的变量）、宏名、检定编号、标签、链接目标与世界资料的文本字段。替换只覆盖语义明确的位置，执行前逐条核对原文（对不上就跳过）并创建操作前保护版本；段落标题与链接目标不参与替换。
- 全局变量与宏分析（`src/services/variableAnalysis.js` + `VariableAnalysisPanel.vue`）是只读分析：复用词法扫描区分读取与写入，StoryInit 段落与工程脚本里的写入算初始化；临时变量不参与未初始化判断。结论只来自静态字符串匹配，界面注明局限。

## 10. 尚未实现

按 `PROJECT_PLAN.md` 的阶段继续：P3 剩余部分（全局搜索与替换、全局变量与宏分析、自定义模板库）、P4 测试与调试、P5 跨设备与离线。P4 的调试隔离需要处理预览 iframe 与编辑器同源的问题，见 `KNOWN_ISSUES.md`。
