# Craftwise · dsh-craftwise

<img src="https://raw.githubusercontent.com/XFY9326/dsh-craftwise/main/icon.svg" width="80" height="80" alt="Craftwise Logo" />

**Think deeper. Build better. Evolve wisely.**  
深度思考，精良构建，智慧演进。

面向 DSH 的 AI-native Software Engineering Toolkit（AI 原生软件工程工具集）。以 **Human-led, AI-driven Engineering** 为原则：人决定目标、业务规则与关键取舍，Agent 主动发现需求、研究问题、设计方案、实现并验证结果。

Craftwise 通过精简的常驻工程原则和按需加载的专业知识增强 Agent 的判断与执行能力，不提供固定开发流程或特定技术栈的项目模板。适用于新项目、持续开发、局部重构、问题诊断和独立审查。

## 核心能力

- **主动思考与自主执行**：质疑不合理假设，发现遗漏，探索更好的方案；先查证未知并比较更简单的做法；只在业务规则、范围、成本或授权等关键取舍时向用户确认。
- **产品与设计能力**：独立开展需求发现、产品体验、信息架构、交互、视觉与内容设计，不预设产品形态、审美风格或技术栈。
- **专业工程判断**：依据真实需求选择抽象、架构、实现及测试方法；设计考虑演进，实现避免假想需求与过度设计。
- **按证据判断的质量与交付**：主动获取知识、验证实际行为、定位根因，按风险选择检查范围；将明确、反复违反的契约转成成本相称的可执行反馈。
- **离线自足与渐进加载**：稳定专业知识已吸收为本地方法，外链仅供溯源、可选拓展与动态事实补证；不要求用户阅读第三方资料。
- **Agent 执行与上下文工程**：主动选择适用工具、精准检索、可靠编辑、保留执行证据、复用工作记忆、传播重要纠正，并在授权内改善真实工程环境的阻碍。
- **Agent 自我学习与经验积累**：从实际反馈主动反思、召回和提炼有价值的经验，按授权维护可复用技能，通过真实行为对照与后续复用决定保留、精简或淘汰。
- **轻量原生执行策略**：复用 DSH 的 System Prompt、Skill Provider、Goal、Subagent、Team、Workflow、Jobs、Timeline、Auto Resume、Session Query 与配置能力；只提供选择与专业指导，不增加第二套服务、数据库、调度器、Worker 运行时或强制工作流。

## 安装与使用

面向 DSH 0.3 系列（自 0.3.0-rc.1 起）与 0.4.0-alpha.1，不声明支持其他 0.4 预发行版或后续系列；安装声明以 [package.json](package.json) 的 `engines.dsh` 为准。CI 分别检查 0.3.0-rc.1 至 rc.5 及 0.4.0-alpha.1 的原生服务集成，源码锁文件以 rc.5 为基线；请以对应提交的 CI 结果判断已验证版本。未来版本仍需按实际发布验证，不保证仅凭 SemVer 范围即可运行。0.2 系列的宿主会话服务及提示词退休行为存在差异，暂不声明兼容。

### 从源码目录安装

准备 Node.js 26、npm 与可用的依赖来源，在仓库目录执行：

```sh
npm ci
npm run check
```

在 DSH **插件 → 添加插件** 中选择已构建的项目绝对目录，启用插件并开启新会话。目录安装依赖该目录持续存在；更新源码后重新构建、重新加载。

已有构建完成的发行包无需再次编译；按宿主支持的插件安装方式使用，所需运行依赖仍须可用。发行包同时发布到 [GitHub Releases](https://github.com/XFY9326/dsh-craftwise/releases) 与 GitHub Packages（npm 包 `@xfy9326/dsh-craftwise`）；从 GitHub Packages 安装前需配置该作用域的认证。启停、移除与配置均由 DSH 管理，作用于当前配置档，不限于单一对话。

### 日常使用

正常描述目标即可，无需指定固定工作流程，也无需在每次任务中列出技能名。Agent 根据任务选择相关技能，任务范围变化时重新判断。需要针对某一能力工作时，也可以明确要求加载相应技能。

例如：

- “这个需求是否存在更简单的解决方案？先帮我找出关键业务假设。”
- “重新设计这个功能的使用体验，先不决定技术栈。”
- “修复切换对象时偶尔显示旧数据的问题，保留已有设计。”
- “审查这次变更，重点检查真实缺陷、契约与维护成本。”

## 专业模块

Core 随插件启用而常驻，统一工程理念与行为边界。以下专业技能独立启用、按需加载，详细知识随技能提供。

| 模块配置键                                               | 专业能力                                                          |
| -------------------------------------------------------- | ----------------------------------------------------------------- |
| [using](skills/using-craftwise/SKILL.md)                 | Craftwise 使用指南：选择技能、拆分任务、跟踪进度与交接            |
| [product](skills/craftwise-product/SKILL.md)             | 需求发现、Grill、方案探索、领域建模、价值取舍与业务验收           |
| [architecture](skills/craftwise-architecture/SKILL.md)   | 系统设计、模块边界、接口契约、数据与质量属性                      |
| [development](skills/craftwise-development/SKILL.md)     | 代码设计、实现、调试、重构及复杂度治理                            |
| [design](skills/craftwise-design/SKILL.md)               | 产品体验、信息架构、UI/UX、交互、视觉创造力、内容、图标与设计治理 |
| [frontend](skills/craftwise-frontend/SKILL.md)           | 组件、状态、异步与数据交互、样式、性能、可访问性及目标平台验证    |
| [quality](skills/craftwise-quality/SKILL.md)             | 有效测试、代码审查、证据复核与增量质量治理                        |
| [knowledge](skills/craftwise-knowledge/SKILL.md)         | 项目知识、文档设计、权威来源与持续维护                            |
| [research](skills/craftwise-research/SKILL.md)           | 主动求知、证据判断、技术选型与最小实验                            |
| [security](skills/craftwise-security/SKILL.md)           | 安全设计、信任边界、访问控制与供应链                              |
| [delivery](skills/craftwise-delivery/SKILL.md)           | 构建、交付、运行诊断、性能、迁移与恢复                            |
| [collaboration](skills/craftwise-collaboration/SKILL.md) | Agent 协作、模型调度、工作区与逻辑提交                            |
| [execution](skills/craftwise-execution/SKILL.md)         | 工具选择、可靠编辑、批量执行、日志证据、上下文及工作记忆          |
| [learning](skills/craftwise-learning/SKILL.md)           | 自我反思、历史经验召回、踩坑记录、技能自动提炼与持续演进          |
| [writing](skills/craftwise-writing/SKILL.md)             | 文本审查与改写、术语一致、去套话与可读性                          |

使用指南的技能名是 `using-craftwise`，配置键是 `using`。不确定如何选用或组合技能时再加载它；关闭指南不会关闭其他技能或 Core。其余技能名为 `craftwise-` 加模块配置键，例如 `craftwise-design`。

多步骤任务优先用宿主已有的任务树或任务板记录依赖、负责人和验收条件，在进展、阻塞或范围变化时及时更新。团队负责人（lead）不在前台执行会阻塞协调的任务；将耗时工作委派或交给受管后台作业，自己负责协调、核验与集成。

**Product、Design 与 Frontend 相互协作，不分先后顺序。** Product 关注要解决的问题、价值及业务语义；Design 从用户目标推导可理解、好用、有品质的产品体验，无需预先确定技术栈；Frontend 负责可靠实现界面软件，涵盖 Web、桌面、移动及其他交互平台。纯设计、纯工程或完整开发任务可按实际需要选择其中一项或多项。

**Writing 处理文字本身的用词、句式与语气。** 界面文案的内容取舍由 Design 负责，文档结构与权威来源由 Knowledge 负责；纯文字审查或改写可只启用 Writing。

## 配置

在 DSH 的**设置 → Craftwise 技能**或 Craftwise 插件页调整。也可以直接编辑 DSH 原生插件配置中的 `modules`（全局）、`projects`（本地目录覆盖）和 `skillReminderInterval`（全局）。模块配置默认空，所有专业模块默认开启；设置页和配置文件读写同一份数据。

- 全局区为每个专业模块提供开关。更改写入明确的布尔值，不通过删除配置来表示开启。
- 项目区按目录提供“继承、开启、关闭”三态。“继承”表示该目录不设置这一模块，仍按最近的上级项目或全局设置生效。
- 项目目录必须是本地绝对路径；按规范化路径匹配，规范化后重复的目录会被拒绝，设置页保存时写入规范化后的目录键。设置页可从已有 DSH 工作区选择目录，也可手动输入本地目录路径。设置页基于当前生效配置编辑：保存只提交实际改动，全局开关按字段写入，项目区一次写入完整的项目覆盖表；并检查保存前读取的配置版本，版本冲突或配置被拒绝时保留草稿。
- 保存无需重启插件，下一次技能发现使用新值；新会话可核对完整技能目录。已进入会话的提示词和已读取的技能正文不会撤回。
- 关闭专业模块只影响本插件的技能目录与读取；关闭全部专业模块仍保留 Core，停用整个插件才移除 Core。
- Skill 周期提醒间隔默认是 40 个模型步骤，接受非负整数；设为 `0` 禁用。宿主配置校验会将显式 `null` 视为缺省并回退到 40。配置热更新后生效。当前目录的 Craftwise 模块全部关闭时不发提醒；提醒的判断范围不限于 Craftwise，也包括其他可用 Skill。
- 提醒是尽力而为：当前 DSH 无法从公开的步骤钩子可靠区分空消息的工具续步与结束检查，因此不会向空消息步骤添加提醒；当前通用工具接口也无法确认 PTC 绑定中的 Skill，因而在无法确认调用能力时跳过。原生目录提醒的同一步去重依赖钩子顺序，其他插件插队可能影响去重。提醒使用宿主消息机制并进入会话历史，不会自行启动或延长任务。

以下为配置对象示例，不是需要写入项目仓库的配置文件：

```json
{
  "skillReminderInterval": 40,
  "modules": {
    "design": false,
    "frontend": false
  },
  "projects": {
    "/work/console": {
      "design": true,
      "frontend": true
    },
    "/work/console/tools": {
      "frontend": false
    }
  }
}
```

此例中，普通目录关闭 Design 和 Frontend；`/work/console` 及其子目录启用两者；`/work/console/tools` 仅关闭 Frontend，Design 继续继承父目录配置。其他模块保持默认开启。

- 每个模块独立取最近祖先目录的显式布尔值，未设置项继续继承全局设置或默认值。
- 项目键必须为本地绝对目录，按规范化路径匹配；不匹配同前缀的兄弟目录，不解析符号链接，也不推断 Git 仓库根。独立工作树需按实际目录配置。
- 无目录、非绝对路径或显式指定 host 的查询只使用全局值。

模块开关不是安全访问控制，不控制其他提供方的同名技能，也不会撤回已进入历史上下文的知识。

## 离线使用

Craftwise 自身不需要外网访问。只要 DSH、模型服务和必要依赖已在目标环境可用，插件注册、配置、全部专业技能和稳定参考即可离线运行；不在运行时下载、自动同步或执行外部资料。

源码安装时提前准备对应平台的 Node.js、锁定依赖及其 npm 缓存或内网镜像。已有完整 npm 缓存时，可以在目标环境尝试：

```sh
npm ci --offline
npm run check
```

缓存不完整时需补齐依赖制品，不能假定离线参数能够代替缺失的依赖。也可在具备构建环境的机器生成发行包（`npm pack`），并将发行包及必要运行依赖提前准备到目标环境。插件不包含 DSH 宿主、模型服务或项目所需的浏览器、构建工具等外部依赖。

对具体 API、版本差异、兼容性或当前漏洞等动态事实，优先使用项目已有源码、类型、本地文档、测试和实验；外网可用且确有信息缺口时再查证。无法确认的事实标为未验证，继续其他可独立完成的工作。

## 工作方式与能力边界

Craftwise 通过一个常驻 Core 和一个原生 Skill Provider 提供知识。Core 先区分简单任务和需要专业判断的问题；简单明确的任务直接做，专业方法确有需要或用户指定技能时先加载对应正文，再按具体缺口选读引用，摘要和既有印象不代替正文。任务性质变化再判断；知识足够即执行，复用仍有效的正文和证据。技能不是工作流阶段，跨技能引用是可选补充，不构成依赖；常规检索、测试、提交或一次失败不自动触发附加技能。未启用或不可用的技能不绕过开关，继续可完成的工作并披露实质限制。标准主、子作用域使用全局注册，自定义预设若替换提示词、遮蔽同名技能或移除技能工具，不能保证同等可见性。

通用专业知识由 Craftwise 维护；项目业务规则、技术选型、设计语言与工程约束由项目自身维护；现场证据和临时决定属于当前任务。AGENTS.md 是项目特有约束、导航及真实工作入口，不是通用 SKILL 或历史流水。Knowledge 提供[编写、审查及维护 AGENTS.md 的方法](skills/craftwise-knowledge/references/agent-instructions.md)，包括嵌套作用域、宿主发现和实际生效核对，不强制创建文件或固定模板。不会把单个项目的偏好自动推广成通用规则，也不会在日常开发中自动改写插件自身。

Collaboration 负责按任务选择 DSH 原生执行机制：长期目标使用 Goal，独立工作按需使用 Subagent/Team/Workflow，Ralph 仅在用户明确要求时使用，长时间执行使用宿主 Jobs 或终端，进度展示、自动恢复与历史召回使用对应原生能力。这些机制由宿主提供，Craftwise 不实现第二套驱动、任务库、调度器、恢复系统或权限系统；实际可用性要按当前 Profile、Agent Preset、作用域与权限核对，缺失时安全降级。Craftwise 不提供固定专业领域 Agent Preset 或 Workflow 模板，专业方法由 SKILL 与项目规范承载。完整策略见[原生执行机制与长期任务](skills/craftwise-collaboration/references/native-execution.md)。

Collaboration 也支持在用户明确要求或其认可的项目工作流明确允许时自主进行逻辑提交，无需逐次请示。仅授权修改代码不等于授权暂存或提交；缺少提交授权时保留工作区及既有暂存状态。远端写入、合并、改写历史与发布分别核实授权，当前任务的限制优先，详见 [Git 授权与工作区约定](skills/craftwise-collaboration/SKILL.md#工作区与-git-授权)。

Execution 指导使用现有工具与工作信息能力；Learning 指导从实际成功和失败提炼可复用经验，复用时核实并在授权范围内自主记录、合并、修正或形成项目/全局 SKILL。它们不自建代码图谱、日志服务、缓存、记忆库或后台学习系统。启用 Learning 不授予长期、全局或跨项目写入权限；已有明确维护授权时无需逐项确认，具体持久化与技能发现由实际宿主能力决定。用户可在项目现有规范或宿主认可的授权入口一次明确允许维护项目经验及项目 SKILL（例如「允许在本项目现有知识及技能目录内自主记录和修订经验证的经验，不写全局、不共享」）；项目代码修改授权本身不自动扩大为长期全局授权。普通任务不得自动改写 Craftwise 自身、Core 或授权规则。

Craftwise 是专业能力与行为引导层，不是强制安全边界、自动审查门禁或任务调度系统。它指导 Agent 发现实际环境和反馈缺口，优先使用现有测试、类型、Lint、权限、脚本及诊断入口，不替项目建设新的 Harness。它不代替项目权限、独立 CI 或真实用户验证。技能选择、设计水平及执行效果仍取决于实际模型、宿主、工具与任务条件。

## 开发与验证

源码仓库的维护约束见 [AGENTS.md](https://github.com/XFY9326/dsh-craftwise/blob/main/AGENTS.md)。

| 命令                   | 用途                                                   |
| ---------------------- | ------------------------------------------------------ |
| `npm run check`        | 格式、Lint、编译、测试与未使用项检查，作为统一验证入口 |
| `npm run format`       | 使用 oxfmt 格式化仓库文件                              |
| `npm run format:check` | 使用 oxfmt 检查格式                                    |
| `npm run lint`         | 使用 oxlint 检查 TypeScript 与 JavaScript              |
| `npm run knip`         | 使用 knip 检查未使用文件、导出与依赖                   |
| `npm run build`        | 编译宿主代码、检查客户端类型并打包浏览器入口           |
| `npm test`             | 测试已有编译产物；修改 TypeScript 后应先构建           |
| `npm pack`             | 构建并生成发行包                                       |

[CI](https://github.com/XFY9326/dsh-craftwise/actions/workflows/ci.yml) 在锁文件基线执行完整 `npm run check`（含格式、Lint、knip），其余版本执行 `npm run check:compat`。每组安装后核对宿主依赖版本，断网编译并运行全部测试，检查模块配置继承、独立启停、原生提供方优先级、参考文档在 `SKILL.md` 中的直接链接、资源读取及发行包内容；复用构建产物并在解包目录中运行宿主与静态资源套件。Core 与目录长度仅作诊断，不把提示词字面匹配当成 Agent 行为测试。设置页属于 DSH Web 客户端，需在目标 DSH 版本的实际页面复验；上述自动检查不覆盖浏览器交互。

DSH 能力的版本核查、默认状态、源码依据与 Craftwise 的运行时边界见 [DSH 原生能力基线](docs/dsh-capabilities.md)。

常规 CI 只在分支推送、PR 和手动触发时执行。推送 `v*` 标签触发独立的发布工作流：标签必须等于 `v` 加 `package.json` 的 `version`，并等待该提交在 `main` 上的 CI 成功后才发布，不重复运行 CI 矩阵；标签或版本不一致、CI 未成功时失败且不发布。对应版本或 Release 已存在时跳过该发布步骤。发布使用 `npm pack` 生成的发行包，同时创建 GitHub Release 并发布到 GitHub Packages。

上述测试验证插件集成及发行资源，不代表完整 DSH 宿主离线安装、标准与 PTC 模式的真实会话行为或 AI 工程质量改善已完成实测。行为验收方案见 [test/evaluation.md](https://github.com/XFY9326/dsh-craftwise/blob/main/test/evaluation.md)。

源码仓库提供独立离线评估工具 `npm run -s measure -- <评估会话文件> ...`，仅处理明确指定、独立、单实际模型路由、单轮且已完成的 DSH v4 会话，不支持重试或中断响应的精确计量。统计步骤、工具结果及已知用量，不监听日常会话或导出消息正文；结果含标签、模型、工具和合法格式的技能名称，分享前核对敏感性。它不是长期多 Agent 任务或所有模型尝试的完整成本统计器。

比较两个版本、模块或插件开关时，见[配对评测操作](test/evaluation.md#复用配对评测)与[可替换题库](test/evaluation/cases.json)。`npm run -s compare -- init test/evaluation/cases.json` 生成计划，`npm run -s compare -- run <计划文件>` 汇总人工或独立验收分数、失败与实际成本。另见[路由负控、隔离工程和多 Agent 成本核算](test/evaluation.md#路由真实工程与任务成本)。评测工具不随插件发布。

## 许可证与第三方知识出处

Craftwise 自有代码与知识采用 [MIT 许可证](LICENSE)。吸收、改编的第三方材料仍遵循各自适用的许可；来源、调整与许可范围在对应知识处注明。下表用于归属核对，不是使用插件的必读资源。

| 已吸收的知识                                                                                                                                                               | 许可                                                                                                                                                 |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Product：领域术语、决策树](skills/craftwise-product/discovery.md)                                                                                                         | [MIT](skills/craftwise-product/references/LICENSE.community)                                                                                         |
| [Architecture：深模块与隔离](skills/craftwise-architecture/references/boundaries.md)                                                                                       | [MIT](skills/craftwise-architecture/references/LICENSE.community)                                                                                    |
| [Development：诊断方法](skills/craftwise-development/references/diagnostics.md)                                                                                            | [MIT](skills/craftwise-development/references/LICENSE.community)                                                                                     |
| [Design：信息架构、交互](skills/craftwise-design/references/interaction.md)及[视觉、内容](skills/craftwise-design/references/visual-content.md)                            | [MIT](skills/craftwise-design/references/LICENSE.community)                                                                                          |
| Quality：[测试](skills/craftwise-quality/references/tests.md)、[审查](skills/craftwise-quality/references/review.md)、[门禁](skills/craftwise-quality/references/gates.md) | [MIT](skills/craftwise-quality/references/LICENSE.community)、Google 改编部分 [CC BY 3.0](skills/craftwise-quality/references/LICENSE.google-review) |
| [Knowledge：文档分类与质量方法](skills/craftwise-knowledge/SKILL.md)                                                                                                       | Diátaxis 改编部分 [CC BY-SA 4.0](skills/craftwise-knowledge/references/LICENSE.diataxis)                                                             |
| [Security：授权与供应链安全](skills/craftwise-security/references/security-practices.md)                                                                                   | [CC BY-SA 4.0](skills/craftwise-security/references/LICENSE.owasp)                                                                                   |

优先消化稳定且有价值的知识，整合到对应的 Craftwise 专业方法中。只有不能合理提炼且确有独立阅读价值的参考才保留必要原文或选段，并审查冲突、依赖与许可；不把完整第三方 SKILL、索引或检查清单当作执行入口。来源链接仅供追溯，易变的官方 API、版本、工具和安全公告等链接仅供可选核对。插件不要求外网访问、额外插件或用户逐层阅读外部材料，不运行时同步或自动执行外部指令。不随包分发外部工具或品牌资产。
