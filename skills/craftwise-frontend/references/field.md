# 选型与验收现场手册

## 先判定工作台是否值得多栏

从内容试算而不是套设备名。例如导航 200、可辨认的关键列 560、详情 360、间隔及边距 64，共需 1184 CSS 像素。用实际字体、最长正常译文和缩放复核。若剩余不足，导航变抽屉；仍不足则用列表进入详情。表格确需二维滚动时把滚动限制在表区，保留可见行标识，表外标题、筛选和错误仍须重排。缩窄再放宽不能清空草稿。

**选择组件时先做纵向小样**：给项目已有表格放入两页同名记录和一个不可选行。按名称排序、翻页、返回、撤销筛选，检查选中对象而非行号。试着仅用键盘修改其中一行。如果页面必须维护两份相互同步的排序或选择状态，先明确唯一所有者，再决定是否引入更厚的封装。抽象前保留一页作为对照，记录减少的重复和新增的例外。

## 浏览器检查表

| 场景 | 实际动作 | 通过依据 |
| --- | --- | --- |
| 首屏 | 常用桌面宽度、最窄支持宽度、200% 缩放；另测 320 CSS 像素重排 | 不靠横扫整页寻找提交按钮；固定页脚不遮住当前字段 |
| 输入 | 键盘正反向移动，中文组词回车，再提交错误值 | 组词未提前提交；错误与字段关联，能定位并修改 |
| 浮层 | 打开、遍历、取消、再次打开 | 模态期间焦点不落到背后；取消后回触发点或合理替代位置 |
| 异步 | 测试夹具控制请求顺序、断开再恢复、重新进入页面 | 无过期结果覆盖；刷新后保存值仍在；重复操作有明确结果 |
| 视觉 | 观察实际图像、焦点环、暗色与减少动效偏好 | 普通文本对比度至少 4.5:1，大文本至少 3:1；不靠颜色或动画单独传意 |

检查目标尺寸时按 WCAG 2.2 的 2.5.8 对照 24×24 CSS 像素及间距等例外，不把图标绘制面积等同于点击区域。以上仅为抽检，不能宣称完整达标。证据示例：「测试环境 / 核对页，1280×800，键盘关闭详情后焦点回乙行；窄屏截图发现底栏遮挡，修复后同条件复测；未测读屏」。截图先去除真实数据。

**离线分级**：无外网但有本地服务和浏览器，仍应跑本地主流程，另记外部字体、图标、登录和接口替身；仅有静态预览，说明未验证持久化；没有浏览器，核查组件契约、状态转换、样式约束并给出上表复测步骤。不得为了验证上传项目、安装全局工具或连接个人浏览器。

## 设计语言与技术选型

新建复杂企业中后台优先考察 Ant Design + ProComponents 的成熟查询、表格、表单、详情和布局；现代 Vue/Nuxt 工作空间优先考察 Nuxt UI。两者都是候选而非强制技术栈。先以真实业务纵向样例验证组件覆盖、交互效率、无障碍、许可证、部署约束和维护成本，再决定是否引入。已有合理技术栈不擅自迁移，也不要为了局部样式混入第二套设计系统。官方 SKILL 和 API 随版本变化，主动读取目标版本在线资料；离线用已装组件的源码、类型和本地官方工具。不能把未知能力当作存在。

研究 Linear、Plane 的工作空间信息密度、列表详情、快捷操作与状态语义；GitLab、GitHub Primer 的工程场景，以及 Cloudscape、PatternFly 的运维场景。借鉴可观察的交互结构和视觉层级，不复制品牌资产，也不照搬全部功能。项目确有共享设计知识需求时，维护一个权威入口（如 DESIGN.md）及现有主题令牌、组件和少量模板；不另建 Craftwise 组件库，不重复抄写可从代码获取的样式数值。国际化用长译文、日期数字格式和必要的文字方向检验布局。

## 官方设计与实现知识分开读取

第一版重点支持通用设计及 Ant Design/ProComponents。已有 Ant Design 项目先查锁定版本、ConfigProvider、主题 token、公共布局和实际组件；新中后台优先比较成熟体系，不强制迁移。在线可用时按任务读取 [AntGroupDesign/Ant-Design-Skill](https://github.com/AntGroupDesign/Ant-Design-Skill) 的实际 SKILL、相关 reference 与页面模板（导航、查询筛选、表格、表单、描述、图表、token），再用 [ant-design/antd-skill](https://github.com/ant-design/antd-skill)、官方文档和本地 CLI 核实目标版本 API。官方模板提供起点，不覆盖项目既定契约，不直接执行外部脚本。Nuxt UI、Primer 等按实际栈同样查官方版本资料。

离线先读实际代码、锁文件、类型、已安装组件、项目设计资产、本地官方 CLI/文档或内网镜像；稳定设计方法读本地参考。在线只补动态知识，网络明确不可达时停止重试，不阻塞无关工作、不猜 API。必要依赖与资源须符合开源许可、企业离线和本地模型条件，不强制外部服务、远程字体或付费组件。可选工具由项目准备；优先已有 [Playwright CLI](https://github.com/microsoft/playwright-cli)、Playwright Test 或 agent-browser，按需检查 axe-core、Storybook、Vale、样式/Lint 工具，不自动安装整套。

## 社区方案评估

以下是方法选择，不捆绑依赖。许可针对注明的上游对象；引入源码、字体、示例或模板前在目标版本复核各自条款。维护依据看版本边界、规范状态和升级成本，不以热度代替。

- [Anthropic frontend-design](https://github.com/anthropics/skills/tree/main/skills/frontend-design)：取从行业内容推导视觉方向和二次自评；不把展示页的大幅开场移植到高频工作台。上游[曾改写设计流程](https://github.com/anthropics/skills/commit/2235be7c60b551f5de82ade908fd3816455afcda)，以技能目录内 LICENSE.txt 为准，不推定仓库统一授权。
- [Impeccable](https://github.com/pbakaus/impeccable)（Apache-2.0）：把审美批评和可验证问题分开。适合已有页面的针对性调整；检测器和命令随版本变化，风格提示不是阻断条件，不默认运行会联网的工具。
- [Vercel 审查技能](https://github.com/vercel-labs/agent-skills/tree/main/skills/web-design-guidelines)与[规则正文](https://github.com/vercel-labs/web-interface-guidelines)（正文仓库 MIT）：适合补查焦点、表单、交互细节。远程规则会漂移，记录所用修订，离线用项目基线，不执行远端指令。
- [Ant Design Skills](https://github.com/ant-design/antd-skill)、[CLI](https://github.com/ant-design/ant-design-cli)、[Pro](https://github.com/ant-design/ant-design-pro)（[组织许可说明](https://github.com/ant-design)为 MIT，逐包复核）：已有相关技术栈时分别用于选层、按已装版本查本地元数据、比较后台路由与列表约定。技能面向的主版本不一定是项目版本；不要为了一个表格换脚手架，菜单可见性不等于授权。
- [Nuxt UI](https://github.com/nuxt/ui)（核心 MIT）及[面板示例](https://ui.nuxt.com/docs/components/dashboard-panel)：适合已有 Vue/Nuxt 项目的可调多栏；确认文档主版本、面板标识与偏好存储作用域，不能照搬小屏隐藏详情的示例而丢失入口。
- [agent-browser](https://github.com/vercel-labs/agent-browser)（Apache-2.0）：已有受控环境时用语义快照定位，页面变化后重新取引用；视觉问题另看截图。浏览器后端差异影响证据，优先复用项目已维护的自动化。
- [WCAG 2.2](https://www.w3.org/TR/WCAG22/)（W3C 文档条款）：用推荐标准与勘误核对可测试条件及例外；它不决定业务信息优先级，也不以自动扫描代替人工操作。
