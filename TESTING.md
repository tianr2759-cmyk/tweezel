# 测试

记录实际执行过的测试与结果。环境限制与未验证项在第 6 节。

## 1. 环境

- Windows 11（10.0.26300），Node v24.15.0，npm 11.12.1，PowerShell。
- 浏览器：本机 Chrome 159（无头模式），由 Playwright 1.66.1 驱动。
- 手机视口模拟：360×800（设备像素比 3、触摸、locale zh-CN），以及 390×844、430×932、768×1024、1280×800。
- 没有真实 Android 设备。

## 2. 命令

| 目的 | 命令 |
| --- | --- |
| 安装依赖 | `npm ci` |
| 开发服务器 | `npm run dev`，访问 `http://localhost:8080/tweezel/` |
| 生产构建 | `npm run build` |
| 代码检查 | `npm run lint` |
| 单元测试 | `npm run test:unit` |
| 浏览器测试 | `npm run test:e2e`（需要开发服务器；未启动时自动启动） |
| 生成验收测试工程 | `node tests/fixtures/generate.mjs` |
| 性能测量 | `node tests/e2e/perf.js [工程文件]` |
| 生产构建冒烟 | `npm run build`，再 `node tests/e2e/serve-dist.js`，再 `node tests/e2e/dist-smoke.js` |
| 修改前基线（只适用于原版） | `node tests/baseline/capture.mjs original-run original` |

## 3. 修改前基线（原版 1.5.1，提交 `2726633`）

| 项目 | 结果 |
| --- | --- |
| `npm run build` | 通过，29.2 秒；产物文件名与上游 `docs/` 中的构建一致 |
| `npm run lint` | 失效（未安装 `@vue/cli-plugin-eslint`） |
| `npx eslint src --ext .js,.vue` | 通过 |
| 故事格式加载 | 8 个全部失败（`raw.githubusercontent.com` 无法解析） |
| 导出 | 界面显示"导出完成"，实际下载的是空文件 |
| PWA 清单 | `start_url` 与 `scope` 为 `/tweezel-web/` |
| 控制台 | 25 条资源加载失败 |

360×800 视口实测（`tests/baseline/original-run/original.json`）：

- 剧情编辑器不换行：编辑区内容宽 8071px，可见宽度 344px。
- 编辑器高度 28px，下方大片空白。
- 输入 697 个字符耗时 6489 ms（9.31 ms/字，工程很小）。
- 段落名称输入框高 24px，弹窗关闭按钮 32×32。
- 刷新后内容能恢复（localStorage）。

2000 段、约 100 万字符的工程（`tests/e2e/perf.js`，`MODE=original`）：

- 逐字输入 31.3 ms/字，最大 47 ms。
- 输入 200 个字符触发 200 次同步写入，每次 1.11 MB。
- 打开 2000 行列表 3.3 秒。

## 4. P0 之后的实际结果（2027-01-01）

| 项目 | 命令 | 结果 |
| --- | --- | --- |
| 单元测试 | `npm run test:unit` | 76 项全部通过 |
| 代码检查 | `npm run lint` | 通过 |
| 生产构建 | `npm run build` | 通过 |
| 浏览器测试 | `npm run test:e2e` | 25 项全部通过 |
| 生产构建冒烟 | `node tests/e2e/dist-smoke.js` | 通过 |

浏览器测试覆盖：

- 启动后默认简体中文，新建工程，进入段落列表，控制台无错误。
- 自动换行：不改文本、无横向滚动、可关闭、刷新后保持。
- 自动保存到 IndexedDB，刷新后恢复，不写旧键。
- 组合输入（DevTools 协议模拟）：组合中不写入存储、不重置编辑器；组合中按回车不应用段落名称。
- 8 个故事格式都能本地加载并运行。
- 导出的 HTML 可脱离编辑器独立运行并跳转段落。
- Twee 导出后重新导入，正文保持完整（含正文中的 `::`）。
- 全部工程备份导出、删除、导入恢复；无效文件导入不破坏已有工程。
- 删除工程与段落需要确认，取消后数据不变。
- 旧版 localStorage 数据迁移，旧键保持不变，旧设置被继承。
- 历史版本创建、恢复、删除。
- 编辑器显示设置与语言持久化。
- 保存失败提示、重试、编辑内容不丢失。
- 五个视口宽度下无横向溢出，可见交互元素高度不小于 44px。

生产构建冒烟：

- Service Worker 已注册并激活。
- 清单 `start_url`、`scope` 为相对路径，图标可访问。
- 断网后重新加载：应用可打开，工程仍在，游戏可运行。

构建产物（gzip 后）：vendor 303 KB，应用 32 KB，样式 14 KB；故事格式 7 个文件共约 2.7 MB（gzip 约 760 KB）。

性能（桌面 Chrome，360×800 视口）：

| 工程 | 导入 | 打开列表 | 打开编辑器 | 逐字输入 | 保存写入 | 导出 HTML | 导出 Twee |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 500 段，19 万字 | 89 ms | 0.7 s | 130 ms | 10.3 ms/字（改前） | 1 次，3.2 ms | 1.0 s，1.19 MB | 0.48 s |
| 2000 段，97.6 万字 | 138 ms | 2.2 s | 275 ms | 4.5 ms/字，最大 11 ms | 1 次，5.7 ms | 0.99 s，3.5 MB | 0.41 s，2.76 MB |

2000 段工程的逐字输入在深度监听方案下是 27.4 ms/字，改为显式标记改动后降到 4.5 ms/字。

## 5. 验收测试工程

由 `tests/fixtures/generate.mjs` 生成到 `tests/fixtures/out/`（确定性输出，不纳入版本库）。

| 文件 | 内容 |
| --- | --- |
| `chinese-long` | 大量中文长文本的普通剧情 |
| `variables` | SugarCube 变量与条件判断 |
| `custom-js-css` | 自定义 JavaScript 与 CSS |
| `nested-checks` | 三层嵌套检定，附示例 `check` 宏 |
| `compound-checks` | AND、OR 复合检定 |
| `region-rpg` | 人物、地点、任务、时间系统的地区型 RPG |
| `stress-500` | 500 个段落 |
| `stress-2000` | 2000 个段落，约 100 万字符 |
| `legacy-original`、`legacy-original-all` | 原版导出形状的兼容工程 |
| `other-formats` | Harlowe、Chapbook、Snowman 回归工程 |

P0 的自动化测试实际使用了 `stress-2000`、`legacy-original` 的数据形状与新建工程。检定、地区型 RPG、其他格式的工程已生成，供后续阶段使用。

## 6. 未验证

- 真实 Android 设备与真实中文输入法。组合输入只用 Chrome DevTools 协议模拟，不能替代真机测试。
- Safari、Firefox、iOS。
- 中低端手机上的实际延迟。性能数字来自桌面 Chrome。
- 应用更新（Service Worker 换版）时的行为。只验证了断网重载不丢数据。
- localStorage 回退模式没有在真实"IndexedDB 不可用"的浏览器里运行，只用假后端做了单元测试。
- 存储损坏时的界面流程只有单元测试。
- 自动历史版本（15 分钟间隔）没有在浏览器测试中等待触发，只验证了手动版本、操作前保护版本与恢复。
- 500 段与 2000 段以外规模的性能。

## 7. P1 的实际结果（2027-01-02）

| 项目 | 命令 | 结果 |
| --- | --- | --- |
| 单元测试 | `npm run test:unit` | 124 项全部通过 |
| 代码检查 | `npm run lint` | 通过 |
| 生产构建 | `npm run build` | 通过 |
| 浏览器测试 | `npm run test:e2e` | 39 项全部通过（P0 的 25 项与 P1 的 14 项） |

P1 浏览器测试覆盖：

- 链接面板插入剧情链接，编辑器保持焦点，可一步撤销与重做。
- 带显示文本的链接留下占位符。
- 条件判断包裹选中的文本，占位符处于选中状态，包裹可一步撤销。
- 多个占位符可用"下一个"依次填写。
- 变量面板列出工程中的故事变量与临时变量并插入。
- 组合输入进行中点击工具栏不执行动作。
- 检定生成器：三层嵌套、重复编号检测、未定义宏与已定义宏的提示。
- 复合检定 OR 的生成结果与文档示例一致。
- 示例模板填写参数后插入，并提示宏未定义。
- 自定义模板、自定义按钮、隐藏与排序，刷新后保持。
- 剧情模式与代码模式共享源代码，切换不改变内容。
- 剧情模式可折叠成对的宏块，折叠不改变源代码。
- 工具栏打开搜索与替换面板。

构建产物（gzip 后）：vendor 307 KB，应用 49 KB，样式 16 KB。

性能（2000 段、约 100 万字符，桌面 Chrome，360×800）：逐字输入 5.1 ms/字，最大 11 ms；打开编辑器 379 ms；导出 HTML 1.2 秒。与 P0 的 4.5 ms/字基本一致。

P1 未验证：真实设备上的工具栏与输入法配合；超大文档下折叠查找的性能；Safari、Firefox、iOS。

## 8. P2 第一部分的实际结果（2027-01-02）

| 项目 | 命令 | 结果 |
| --- | --- | --- |
| 单元测试 | `npm run test:unit` | 137 项全部通过（新增 13 项） |
| 代码检查 | `npm run lint` | 通过 |
| 生产构建 | `npm run build` | 通过 |
| 浏览器测试 | `npm run test:e2e` | 41 项全部通过（P0 的 25 项、P1 的 14 项、P2 的 2 项） |

新增单元测试（`tests/unit/world.test.js`）覆盖：空世界与规范化（垃圾输入、未知字段保留、相邻地点去重、任务阶段编号）、编号重复、`ensureWorld` 对旧工程的行为、删除资料时的引用清理、段落删除后的关联清理、地点层级展开与成环处理、段落反查与失效引用、属性引用分析，以及“工程资料不进入导出的 HTML 与 Twee、备份往返保留资料”。

新增浏览器测试（`tests/e2e/p2.spec.js`）覆盖：

- 地点层级、相邻地点（通道类型与旅行时间）、关联段落；写入 IndexedDB 后刷新仍在。
- 删除段落后世界资料里的关联被清理，不再出现失效提示。
- 属性与技能的引用分析能识别正文中的变量。
- 人物与任务的字段、阶段与多种完成方式；按段落反查关联资料。
- 导出的 HTML 不包含世界资料中的文字。
- 360×800 视口下世界页面无横向滚动。

P2 第一部分未验证：真实 Android 设备上的世界工作区与输入法配合；大量资料（数百个地点与人物）下的列表与搜索性能；Safari、Firefox、iOS。

## 9. 线上部署的实际结果（2027-01-02）

部署目标：`https://tianr2759-cmyk.github.io/tweezel/`（fork 的 `gh-pages` 分支，版本 1.8.1）。

| 项目 | 命令 | 结果 |
| --- | --- | --- |
| 单元测试 | `npm run test:unit` | 137 项全部通过 |
| 代码检查 | `npm run lint` | 通过 |
| 生产构建 | `npm run build` | 通过 |
| 本地浏览器测试 | `npm run test:e2e` | 41 项全部通过 |
| 本地生产冒烟 | 先 `node tests/e2e/serve-dist.js`，再 `node tests/e2e/dist-smoke.js` | 通过，含离线打开深层链接 |
| 线上生产冒烟 | `BASE_URL=<线上地址> node tests/e2e/dist-smoke.js` | 通过，含离线打开深层链接 |
| 线上世界工作区 | `BASE_URL=https://tianr2759-cmyk.github.io npx playwright test tests/e2e/p2.spec.js` | 2 项全部通过 |

冒烟新增的检查：离线时直接打开深层链接（世界工作区），由 Service Worker 的导航回退提供应用外壳。

验证过程中发现并修复：

1. GitHub Pages 对子路由返回它自己的 404 页面，刷新或重新打开标签页会直接变成错误页。先在 `gh-pages` 上加 `404.html` 恢复功能，再给 Service Worker 加导航回退，使子路由由预缓存的 `index.html` 响应。
2. 冷启动（浏览器里还没有激活 Service Worker）时直接打开深层链接，服务器返回 404 状态，内容是应用本体；Service Worker 激活后同样的地址返回 200，控制台无错误。

部署方式：`gh-pages` 分支只包含构建产物、`.nojekyll` 与 `404.html`。本机到 `github.com` 的连接不稳定，`git push` 多次超时，最终改用 GitHub 的 Git 数据接口逐个上传有变化的文件，并核对服务器返回的 blob SHA 与本地一致。

未验证：真实手机上的线上版本（世界工作区、输入法配合）；Safari、Firefox、iOS。

## 10. P2 第二部分（物品及装备数据库）的实际结果（2027-01-02）

| 项目 | 命令 | 结果 |
| --- | --- | --- |
| 单元测试 | `npm run test:unit` | 144 项全部通过（新增 7 项） |
| 代码检查 | `npm run lint` | 通过 |
| 生产构建 | `npm run build` | 通过 |
| 浏览器测试 | `npm run test:e2e` | 43 项全部通过（新增 2 项） |

新增单元测试（`tests/unit/worldItems.test.js`）覆盖：物品字段与默认值、自定义属性与相关代码模板的规范化、物品配置的默认值与去重、导出形状（对象与数组）、字段选择、自定义属性、价格与重量的数字导出、JSON / JavaScript / SugarCube 三种生成结果、非法变量名回退、物品与段落的关联与清理，以及“导出不修改工程数据”。

新增浏览器测试（`tests/e2e/p2-items.spec.js`）覆盖：

- 物品资料、相关代码模板与关联段落，写入 IndexedDB 后可读回。
- 数据结构配置（新增自定义属性、取消导出某个字段）、填写自定义属性、生成 JSON 与 SugarCube 初始化语句、下载 JSON。
- 生成的代码没有写入工程：工程脚本与全部段落正文都不含物品标识。
- 360×800 视口下无横向滚动。

未验证：真实 Android 设备；大量物品时的列表与生成性能；Safari、Firefox、iOS。

## 11. 已知问题

见 `KNOWN_ISSUES.md`。
