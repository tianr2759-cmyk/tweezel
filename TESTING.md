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

## 7. 已知问题

见 `KNOWN_ISSUES.md`。
