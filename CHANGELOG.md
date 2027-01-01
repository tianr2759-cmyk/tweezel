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
