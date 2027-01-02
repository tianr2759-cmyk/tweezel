## 1.15.0（P3 第四部分：全局变量与宏分析）

基于 1.14.0。

新增：

- 变量与宏分析（段落管理页的“变量与宏”页签）：只读分析，不修改工程。
- 变量：区分故事变量与临时变量；记录初始化位置（StoryInit 段落与工程脚本）、修改位置与读取位置，每处都能跳到源代码并选中；记录属性与状态对象的访问路径（例如 `$player.knowledge`）。
- 疑似未初始化变量：只被读取、没有找到任何写入的故事变量。
- 重复检定编号：同一编号出现多次时列出全部位置。
- 无法识别的宏：既不在标准宏表里、也没有在工程脚本里找到定义的宏；同时列出工程脚本里定义的宏。
- 工程脚本里可静态识别的声明（var / let / const）。

说明：

- 结论全部来自静态字符串分析：动态 JavaScript、自定义执行逻辑与运行时生成的变量无法识别。
- “疑似未初始化”只是提示，不构成确定性判断；临时变量不跨段落保留，不参与这项判断。
- 标准宏表可能不完整，“无法识别”不等于宏不存在。
- 读写判定只识别明显的赋值（`to`、`=`、`+=` 等与 `++` / `--`），复杂表达式不保证准确。

未验证：真实 Android 设备；超大工程下分析的耗时；Safari、Firefox、iOS。

## 1.14.0（P3 第三部分：全局搜索与替换）

基于 1.13.0。

新增：

- 全局搜索与替换（段落管理页的"搜索与替换"页签）：一次搜索标题、正文、故事变量、临时变量、宏名称、检定编号、标签、剧情链接与工程资料（地点、人物、属性、任务、物品、势力、世界状态、事件）。
- 可以按范围过滤、区分大小写；结果按范围统计并显示上下文片段。
- 搜索结果可以直接跳转：段落结果打开编辑器并选中对应位置，资料结果直接打开对应的资料。
- 全局替换：先预览（所在位置、原文与替换后文字、影响范围），可以全选、全不选或逐条勾选后再执行。
- 执行替换前自动创建操作前保护版本，可以在"历史版本"里恢复。
- 执行时逐条核对原文：预览之后内容被改过的条目会被跳过并计数。

说明：

- 替换只在语义明确的位置进行：纯文本、变量名、宏名、检定编号、标签与工程资料的文本字段。
- 段落标题与链接目标不参与替换（请用段落管理的"重命名"），宏参数里的字符串与注释里的内容不会被改写。
- 断链检测的判定规则没有变化。

未验证：真实 Android 设备；超大工程下搜索与替换的耗时；Safari、Firefox、iOS。

## 1.13.0（P3 第二部分：剧情内部逻辑可视化）

基于 1.12.0。

新增：

- 段落内部逻辑视图（编辑器右上角的树形图标，或"标签与显示设置"弹窗里的"逻辑"页签）：把段落正文解析成只读的结构树。
- 识别 if / elseif / else、嵌套条件、AND 与 OR 组合条件（`and`、`or`、`&&`、`||`，按出现顺序列出连接词，不判断优先级）。
- 识别自定义检定宏与成功、失败等分支（宏名与分支标签取自检定生成器的设置）。
- 识别剧情选项：`[[...]]` 链接与 `<<link>>`、`<<button>>`。
- 每行显示所在行号；点击任意一行会选中对应的源代码并滚动到可见位置。
- 无法识别的宏与 JavaScript（`<<script>>`、`<<run>>`、`<<set>>`）按原始代码显示，并标记分析限制。

说明：

- 视图是只读的：不修改正文，也不提供可视化编辑；逻辑仍然只能在编辑器里改。
- 组合条件按出现顺序列出，不声称运算优先级；括号里的连接词不拆开。
- 断链检测的判定规则没有变化。

未验证：真实 Android 设备；超长段落下逻辑视图的渲染性能；Safari、Firefox、iOS。

## 1.12.0（P3 第一部分：剧情段落管理）

基于 1.11.0。

新增：

- 段落管理页（工程页右上角的列表图标，路由 `/story/:id/passages`）：列表与关系图两种视图。
- 列表：按名称、标签或分组搜索；按分组、颜色、孤立段落、断链段落筛选；显示起始段落、孤立、断链标记。
- 段落操作：重命名、复制、设为起始段落、标签与分组、颜色分类、入站与出站链接查询、删除。
- 重命名预览：先列出将被改写的静态链接（所在段落、链接原文、目标前后对照），由作者选择“改名并更新链接”或“只改名称”。
- 关系图：按静态链接从起始段落分层排布，点击节点跳到对应段落；支持拖动平移、按钮与滚轮缩放、“适应全部”。
- 编辑器里的段落重命名同样会先给出链接更新预览。

说明：

- 只更新能够确定的 `[[...]]` 静态链接（普通、`显示|目标`、`显示->目标`、`目标<-显示`）；设值器形式、多个竖线或箭头、注释里的内容、宏与变量生成的链接都不会被改动。
- 孤立段落只提示，不会自动删除。
- 分组与颜色是编辑器元数据，完整工程备份保留；导出的游戏与 Twee 不包含它们。

修正：

- 段落编辑器里的重命名不再静默破坏指向旧名称的静态链接。

未验证：真实 Android 设备；上千个段落时关系图的渲染性能；Safari、Firefox、iOS。

## 1.11.0（P2 第四部分：时间与世界状态管理器）

基于 1.10.0。

新增：

- 时间与世界（世界工作区的“时间与世界”标签页）：记录时间与日期的变量、记录方式、开局时间与备注；集中查看与修改 NPC 的日程与营业时间。
- 世界状态变量：名称、唯一标识、对应变量或表达式、初始值、描述、关联段落。
- 势力：名称、唯一标识、描述，以及势力关系（对方势力、关系或态度、备注）。
- 事件资料：事件类型（时间、节日、地区事件、任务期限、随机事件、其它）、触发条件、时间条件、地点条件、人物条件、前置事件、可能产生的影响、相关地点、相关人物与关联段落。
- 条件与事件模板：作者自己定义模板，用占位符引用当前事件，点击“生成”后得到可复制或下载的代码。

说明：

- 时间与世界状态只是编辑阶段的资料：编辑器不提供时间推进、日程模拟或事件触发，也不引入统一的世界模拟器。
- 模板生成的代码不会写入工程，也不会改变任何已有的剧情代码；是否采用、放在哪里由作者决定。
- 事件模板的占位符：#{name}、#{key}、#{trigger}、#{time}、#{location}、#{npc}、#{effects}，可写成 #{time:9} 这样的默认值。

未验证：真实 Android 设备；大量事件与势力时的列表性能；Safari、Firefox、iOS。

## 1.10.0（P2 第三部分：地区地图编辑器）

基于 1.9.0。

新增：

- 地区地图（世界工作区的“地区地图”标签页）：用节点图表现地点之间的空间关系。
- 节点：显示地点名称、上级地点、关联段落数量与重要标记；点击节点可以改名、设置上级地点、切换重要标记，并查看关联的剧情段落。
- 连线：点节点面板里的“连接相邻地点”后再点另一个地点即可连接；连线按通道类型区分（道路、室内、特殊通道），可记录旅行时间、通行条件与备注。
- 层级：用虚线表示“属于”，与相邻连线区分开。
- 拖动与缩放：拖动节点调整位置，拖动空白处平移，按钮与滚轮缩放，“适应全部”把节点收进可视区域。
- 搜索与定位：输入地点名称或标识，点结果即可把视图移到该节点并选中它。
- 在地图上新建地点：地点出现在当前视图的中心。

说明：

- 地区地图与剧情流程图是两个概念：地图表现空间关系，不表示叙事跳转，界面上有明确提示。
- 地图只管理编辑阶段的资料：位置、连线与通道类型都不会生成或改变游戏内的地图运行逻辑。
- 地图上的连线按“地点对”合并：创建、修改、删除时两个方向的相邻记录一起处理；地点详情页里各自维护的相邻记录仍然保留。
- 缩放提供按钮与滚轮，没有双指捏合。

未验证：真实 Android 设备上的拖动手感；大量地点时的渲染性能；Safari、Firefox、iOS。

## 1.9.0（P2 第二部分：物品及装备数据库）

基于 1.8.1。

新增：

- 物品管理器（世界工作区的“物品”标签页）：物品名称、唯一标识、描述、类别、价格、重量、稀有度、作者备注、关联剧情段落、自定义字段。
- 相关代码模板：每件物品可以记录若干“名称 + 代码”模板（例如获得物品的宏调用），只作为资料保存，不会自动写入剧情。
- 数据结构配置：作者可以定义物品的额外属性（例如装备槽位、耐久），每件物品都会出现对应的输入框；可以设置导出形状（按唯一标识的对象或数组）、包含哪些字段、变量名，以及价格与重量是否按数字导出。
- 代码生成：在“数据结构与导出”里明确点击后生成 JSON、JavaScript 或 SugarCube 初始化语句（`<<set $items to {...}>>`），可复制或下载。

说明：

- 生成的代码不会写入工程，也不会覆盖作者已有的物品数据库；是否采用、放在哪里（例如 StoryInit）完全由作者决定。
- 变量名不是合法标识符时，生成时退回 `$items`，界面会提示。
- 价格与重量默认按文本导出；开启“按数字导出”后，无法解析为数字的值仍保留文本。
- 物品资料与其它世界资料一样保存在 `story.world` 上，不进入导出的游戏与 Twee。

## 1.8.1（P2 第一部分：离线导航与部署修正）

基于 1.8.0。

修正：

- Service Worker 增加导航回退：直接打开或刷新子路由（段落编辑、运行、世界工作区）时由预缓存的 `index.html` 响应，返回 200，离线时同样可用。
- Service Worker 换版后立即接管（`skipWaiting` 与 `clientsClaim`），不再需要关闭全部标签页才会更新。
- 浏览器测试在导航前等待 Service Worker 就绪，静态托管与本地服务器的结果一致。

说明：

- 静态托管（例如 GitHub Pages）没有单页应用回退，部署产物需要包含与 `index.html` 相同的 `404.html`；冷启动时直接打开深层链接会返回 404 状态，但内容是应用本体，浏览器正常渲染。
- 部署到 GitHub Pages 的步骤与验证结果见 `TESTING.md`。

## 1.8.0（P2 第一部分：地区型 RPG 工程管理）

基于 1.7.0 改造。完成《开发目标.md》阶段三验收项；第六节中的地区地图编辑器（6.2）、物品及装备数据库（6.6）、时间与世界状态管理器（6.7）尚未实现。

新增：

- 世界工作区（工程页右上角的地球图标，路由 `/story/:id/world`）：地点、人物、属性与技能、任务四个管理器，以及“按段落查看”的反查页。
- 世界结构：地点支持多层级（所属上级地点）、重要地点标记、标签、描述、相邻地点（通道类型、旅行时间、通行条件、备注）。列表按层级缩进显示，成环或父节点缺失的地点标记为“层级异常”。
- 人物：身份、所属势力、职业、常驻地点、背景设定、性格特点、日程安排、相关人物、相关任务。
- 属性与技能：类型（基础属性／技能）、对应变量或表达式、初始值、最小值、最大值、成长规则说明；引用分析列出正文里出现该变量或带引号名称的段落。
- 任务：主线／支线／隐藏／可重复、任务状态变量、前置条件、失败条件、时间限制、多阶段（阶段名称、描述、进入条件、多种完成方式）、相关人物与地点。
- 关联机制：每条资料可关联多个剧情段落；段落被删除时自动清理指向它的关联；存在失效关联时给出提示并可一键清理；按段落反查它关联的全部资料。
- 自定义字段：每条资料可自由添加键值对。
- 搜索：按名称、唯一标识、描述、备注、标签过滤。

说明：

- 世界资料保存在工程对象上（`story.world`），随完整工程备份导出与恢复；导出游戏（HTML）与 Twee 时不读取这些字段，游戏运行不依赖它们（单元测试与浏览器测试均已验证）。
- 世界资料只用于编辑阶段的内容组织：不生成剧情代码，不改变游戏内的地图、任务或属性逻辑，也不安装任何宏。
- 引用分析只做静态字符串匹配，无法识别动态生成或变量拼接的引用，界面上有明确提示；作者可手动关联段落。
- 旧工程没有 `world` 字段时按空世界处理，不改动原有数据。

未验证：真实 Android 设备、真实中文输入法、Safari、Firefox、iOS。

## 1.7.0（P1：移动端剧情创作效率）

基于 1.6.0 改造。

新增：

- 快捷输入工具栏：剧情链接、变量、条件判断、SugarCube 宏、属性检定、组件模板、撤销、重做、缩进、退格、搜索；可横向滚动，可调整顺序、隐藏、添加自定义按钮，配置持久化。
- 代码片段：插入后占位符处于选中状态，可用"上一个""下一个"在多个占位符之间跳转；可包裹选中的文本；一次事务完成，可一步撤销；组合输入进行中不执行任何动作。
- 剧情模式与代码模式：共享同一份源代码。剧情模式隐藏行号、弱化宏与变量、突出链接，可折叠成对的宏块；代码模式提供行号、语法高亮、代码折叠、搜索与替换。
- 属性检定生成器：单个检定（任意层嵌套）、复合检定（AND、OR、自定义表达式）、重复编号检测、宏定义核对；宏名、参数格式、分支标签、结果表达式都可修改。
- 组件模板库：十三个类别的示例模板、自定义模板、导入与导出；面板按模板参数生成表单。
- 变量面板：静态识别工程中的故事变量与临时变量。

说明：

- 检定与组件模板只生成普通 SugarCube 文本；编辑器不执行检定，也不向工程安装任何宏。
- 面板会核对工程脚本里是否存在对应的宏定义（字符串层面）；参数顺序、结果保存位置等属于模板假设，界面上有明确提示。
- 示例模板的宏名与参数是占位示例，作者应改成自己工程里的定义。

修正：

- 隐藏行号时覆盖 CodeMirror 基础样式里的 `!important`。

未验证：真实 Android 设备、真实中文输入法、Safari、Firefox、iOS。## 1.6.0（P0：基础编辑体验与数据安全）

基于原版 1.5.1（提交 `2726633`）改造，详见 `PROJECT_PLAN.md`。

新增：

- 剧情编辑器默认自动换行；JavaScript、CSS 编辑器各有独立开关；设置持久化。
- 编辑器显示设置：字体、字号、行高、行号、明暗主题。
- 国际化：简体中文与英文，默认跟随系统语言，可手动切换。
- 工程数据迁移到 IndexedDB，保留旧数据兼容、迁移前备份与回滚；localStorage 作为回退。
- 防抖自动保存、保存状态显示、保存失败提示。
- 历史版本：自动、手动、操作前保护版本，可恢复与删除。
- 删除确认；导入前校验；导入失败不破坏已有工程。
- 故事格式随应用分发（版本不变），离线可用。
- 全部界面支持 360 / 390 / 430 / 768 / 1280 宽度；主要按钮触摸区域不小于 44px。
- 单元测试（Node 内置测试运行器）、浏览器测试（Playwright）、验收测试工程生成脚本。

修正：

- 导出的 HTML 改为标准的单层 `tw-storydata`；段落标签不再导出 `tags="undefined"`；属性转义；中和脚本与样式中的结束标签；工程名按 JS 字符串转义；正文中的 `$&` 等不再被当作替换模式。
- Twee 导入只把行首的 `::` 识别为段落头；往返稳定；导入前校验。
- 备份与导出改用 Blob 下载，文件名保留中文。
- PWA 清单的 `start_url`、`scope` 与图标路径改为相对路径；不再注入指向不存在文件的图标链接。
- 关闭的弹窗不再占据布局。
- 段落编辑器打开时不再自动聚焦，避免手机上一进入就弹出键盘；行号默认隐藏，可在显示设置中开启。

性能（2000 段、约 100 万字符，桌面 Chrome 手机视口）：逐字输入延迟由 27.4 ms 降到 4.5 ms（深度监听改为显式标记改动）。

未验证：真实 Android 设备、真实中文输入法、Safari、Firefox、iOS。

## 0.0.1

Date : 17-April-2022

> The Very First Dev Of This Tools.

List Addition / Changes :

- Edit Existing Story.
  - Edit Title Story.
  - Generate IFID.
  - Set Story Start
  - Create Passage.
  - Delete Passage.
  - Edit Passage.
- Use Custom Javascript And Css.
- You Can Pretty Much Use All Sugarcube `< v2.36.1` Syntax.
- Run Edited Story.

## 0.1.0

Date : 23-April-2022

> Many Changes. Also Dark Theme !.

List Addition / Changes :

- Add, Edit, And Delete Story.
- Backup And Restore Some Story Or All Of Them.
- Remodeling The Layout.
- Now Running The Story In More Clever And Less Complicated Ways.
- Export Your Story To .html For Uploading To Itch.io Or On Your Own Site !.
- Dark Theme. Will Not Use Light. Light Attract Bugs. :3

## 0.1.1

Date : 23-April-2022

> Small Changes.

List Addition / Changes :

- Now You Can Reorder The List Of Story And Passages.
- Fixing Some Styling.

## 0.1.2

Date : 24-April-2022

> Small Changes.

List Addition / Changes :

- Removed "Generate IFID" Button. Since IFID Is Unique ID It Should Only Generate When Creating Story.
- Fixing Some Styling.
- Fixing Some 404 Error Not Found. Hope This Works.

## 0.1.2.X

Date : 25-April-2022 Until 30-April-2022

> Trying New Feature. Wait Till Release.
> I Think I Must Commit Daily. :3.

List Addition / Changes :

- Tying New Styling.
- Test For New Story Formats.
- Test For "How Big The Game Script This Tools Can Handle ?". I Think It's Based On Your Browser. But I Think It Can Handle A LOT.

## 1.0.0

Date : 30-April-2022

> Big Changes. Finally, I Can Use This Tools To It's Full Potentials. :3.

List Addition / Changes :

- Few New Styling.
- Now Support All Official Listed Story Formats On Twine 2. Such As Chapbook, Harlowe, Snowman, And Sugarcube.
- Now Wrap Text Setting Already Made Globally.

## 1.0.1

Date : 16-May-2022

> Small Changes.

List Addition / Changes :

- Few Fix Styling
- Edit Passage Names And Story Title Now No Need To Press The "Set" Button.
- Preparing For Exporting To .apk

## 1.1.0

Date : 29-October-2022

> Very Big Changes !.
> Sorry For Abandoning This Project. :3.
> Now I'm Back With Very Big Updates !.

List Addition / Changes :

- Redesign The App Layout. Now It Looks Clean And Modern Thanks To Daisy UI. :)
- App Theme Will Follow Your Device Theme.
- Play And Export Story Now With Just 1 Button. Easy !. :3.
- Add Ability To Search The Story Names / Passage Names.
- Edit Passage Names Now Need To Press The "Set" Button.
- Upgrade The Version Of Vue.
- Now This App Is A PWA !. U Can Install This App To Ur Device If You Open This App With Chrome Browser !. So U Can Use This App Without Internet !.

## 1.1.1

Date : 5-Feb-2023

> Small Changes.
> Just A Find A Way To Make Apk. Ima Try It.

List Addition / Changes :

- Change `h-screen` class To `window.innerHeight`.
- Change The Icon Created By My Friend. Thanks Brother !.
- Preparing For Exporting To .apk

## 1.2.0

Date : 24-Apr-2023

> Major Changes.
> Adding Much Theme Thanks To Daisy UI.
> And Now It Has LocalStorage Meter. So U Know How Much Data On TweezeL.

List Addition / Changes :

- Added Theme. Many Themes. Check Them Out !.
- Added LocalStorage Meter.
- Learn To Component Some Things. I'll Deal With The Rest Later.
- Change The URL Structure. Now With IFID Instead Of Index. And With PID Instead Of Index.
- Fixing When U Search For Story Or Passage. Sometimes It's Not On The Correct Story Or Passage.
- Fixing Export Sometimes Output 2 Files. 1 Of Them Has 0 Size.
- Fixing Rezise Sometimes Not Responsive.
- Fixing Css And Some Code.

## Android Ver.

Below This. Is Only An Update For Android Version Of The App.

## 1.2.1

Date : 1-June-2023

> Big Update
> Now The App Is On PlayStore !.
> Use The PlayStore Version. It Is Much Better !.
> Maybe I'll Not Update The Web Version Anymore. Sorry :(
> But. If Someday Many People Use My App And Want The Web Version Updated. I'll Update It !.

List Addition / Changes :

- New Android Release !. With Much Recent Feature Available !.
- Ability To Add Image To Your Game.
- New Code Editor !. Check Them Out !.
- Fixing Css And Some Code.

## 1.2.2

Date : 22-August-2023

> Small Update.

List Addition / Changes :

- Fix Import Backup.
- The App Will Detect Any Broken Path Now.

## 1.2.3

Date : 25-August-2023

> Small Update.

List Addition / Changes :

- Fix Missing Path Detection For `->` And `<-`.

## 1.3.0

Date : 28-November-2023

> Major Update.

List Addition / Changes :

- Fix Missing Path Detection For `->` And `<-`.
- Update The DaisyUI To The Newest Ver (4.4.10).
- Update The DaisiUI Layout About The Update.
- Add Additional Condition For Path Detection.
- Add The Passage Error Detection Toggle. (Maybe U Don't Wanna Enable This Because U Know What Are U Doing Or My Passage Error Detection Behave Badly. :P Sorry.)
- Add The Tags Editor On Passage.
- Now Search Can Search Both Passage Name And Passage Tags.

## 1.4.0

Date : 11-August-2024

> Major Update.

List Addition / Changes :

- Now The App Will Be Smaller And Faster Load Due To Using Online Story Format Than Local Story Formats.
- Experimental : Now You Can Use Custom Story Formats. (Tested Only To Official Story Formats. Maybe Not Work At All.)
- Added Error Toast When Failing Load Story Formats.
- Removing Android Build. Too Much Work. Go Back To Old Web Based.
- Now Using Github Pages For Website Build.
- Now Code Editor Have Dark And Light Theme. Who Choose Light Theme ?. Light Attract Bugs. :) That's Why Default Is Dark Theme.

## 1.5.0

Date : 10-November-2024

> Major Update.

List Addition / Changes :

- You Now Can Export To .twee File. (Not Tested Much, But Expected To Work From Twine To TweezeL And Vice Versa)
- You Now Can Also Import From .twee File. (Not Tested Much, But Expected To Work From Twine To TweezeL And Vice Versa)
- Removing All Capacitor Packages. Since I'm Not Gonna Export This App To Android Anytime Soon.

## 1.5.1

Date : 12-May-2025

> Small Update.

List Addition / Changes :

- Bring Back The Export Button. And Add Download Button When Export The Story.

17-May-2025 : Sorry. Deleted And Restored Repo Trying To Enable GitHub Pages. Lesson learned. The Hard Way Possible.
