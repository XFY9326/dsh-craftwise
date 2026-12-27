# DSH 原生能力基线与 Craftwise 边界

本文记录 Craftwise 设计与兼容性维护所依赖的 DSH 能力事实，不注入模型上下文。能力矩阵用于判断应由宿主、官方插件还是 Craftwise 负责，不能作为当前会话“哪些工具可用”的承诺；实际可见性由运行时 Profile、Agent Preset、权限与 Agent 作用域决定。

## 核查范围

- Craftwise 基线：`998e618`（v0.2.2）。
- 下方原生能力矩阵以 `0.3.0-rc.4` 为基线；Craftwise 自身使用的宿主接口还在 `0.3.0-rc.5`、`0.4.0-alpha.1` 和 `0.4.0-rc.1` 的 npm 发布包上验证。不以开发分支或发布标签代替目标版本的实际包。
- 证据级别：
  - **运行验证**：通过本仓库真实 Cordis 宿主服务挂载插件，并核对注册、作用域、配置、清理与模型可见面。
  - **源码/文档核对**：阅读目标版本包内的源码、类型、README 或附带文档；未由 Craftwise 实际挂载验证。
  - **仅文档**：仅有官方说明，未进一步核对实现。
- 本仓库不重新实现下列 DSH 能力，也不为其维护第二套状态。`docs/` 不随 npm 发行包分发。

## 能力矩阵

| 能力                   | DSH 入口（0.3.0-rc.4）                                                                                                                         | 默认与显隐                                                                        | 作用域、生命周期与权限                                                                                                                                                                      | Craftwise 使用与降级                                                                                 | 证据                                           |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- | ---------------------------------------------- |
| Agent 与生命周期       | `@deepseek-ai/dsh-agent`、`dsh-agent-loop`、`ctx.agents`                                                                                       | 基础运行时；按 Profile/Preset 组合 Agent                                          | 创建、恢复、Fork、取消、销毁由宿主负责；`agent.ctx` 隔离作用域注册；Agent 事件为公开生命周期接口                                                                                            | 不创建第二套 Agent 运行时；仅在文档中指导何时使用 Goal、Subagent、Team、Workflow、Ralph              | 源码/文档核对                                  |
| Session 与持久化       | `dsh-session`、`dsh-session-persistence`、`dsh-session-projection`、`ctx.sessions`                                                             | 基础运行时；持久化后端按 Profile 配置                                             | Session 日志是模型历史与持久状态的权威来源；投影与控制器由宿主管理                                                                                                                          | 不建任务数据库、会话存储或恢复系统；恢复前核对真实状态                                               | 运行验证（宿主测试中的投影、技能与提示词服务） |
| System Prompt          | `@deepseek-ai/dsh-system-prompt`、`ctx.systemPrompt.section()`                                                                                 | 基础运行时；全局层与 Agent 作用域层                                               | 注册随 Cordis effect 清理；同名按最近作用域覆盖；卸载后发退休说明；模型可见                                                                                                                 | 注册一个 `craftwise:core` 节，`order: 100`，不插值；不注册其他提示词节                               | 运行验证                                       |
| Skills                 | `@deepseek-ai/dsh-skill`、`dsh-tool-skill`、`ctx.skills`                                                                                       | 基础运行时；本地提供方与打包提供方按 Profile 挂载                                 | 模型只看到名称与描述，正文按需加载；同名按层、rank、提供方顺序竞争；模型/用户可调用策略独立                                                                                                 | 注册本地只读技能提供方；项目与目录配置只过滤目录和正文，不改写宿主发现规则；关闭模块不隐藏其他提供方 | 运行验证                                       |
| Tools Registry         | `@deepseek-ai/dsh-tools`、Native/PTC 根、`ctx.tools`                                                                                           | 工具根与具体工具由 Profile/Preset 挂载                                            | `getAll(agent)` 在每一步捕获可见工具；限制、Guard、审批与权限由宿主执行；PTC 根只暴露 `run_code` 并绑定其他工具                                                                             | 不注册模型工具，不拦截或改写其他插件输出；只指导能力确认、工具选择与失败取证                         | 源码/文档核对                                  |
| Goal                   | `@deepseek-ai/dsh-goal`、`dsh-tool-goal`、`dsh-command-goal`、`ctx.goals`                                                                      | 基础组合通常挂载服务与驱动；Web/SDK Preset 决定是否挂载模型工具与命令             | 同一 Session 最多一个当前 Goal；状态写入 Session 日志；phase 为 active/paused/blocked/complete；activation 为进程内 armed/disarmed；create/edit/pause/resume 需顶层直接人类回合；轮次有上限 | 仅提供 Goal 使用与恢复指导；不注入服务、不监听后重新授权、不模拟 Goal Round Driver、不改写状态       | 源码/文档核对                                  |
| Goal Round Driver      | `@deepseek-ai/dsh-goal-round-driver`                                                                                                           | 基础组合挂载；随 Profile 配置                                                     | 在 Agent 空闲、Goal active 且 armed、仍有轮次时入队同会话续跑；等待子代理树平稳；暂停、取消、卸载、轮次耗尽会停止；恢复/Fork 后不自动重新授权                                               | 指导持续执行与停止条件；不通过自定义 Prompt、定时器或 Hook 模拟自动轮次                              | 源码/文档核对                                  |
| Subagent               | `@deepseek-ai/dsh-subagent`、`dsh-subagent-spawn-in-process`、`dsh-subagent-fork-in-process`、`dsh-tool-subagent`、`dsh-tool-subagent-control` | 基础组合默认提供；Preset 可选择性暴露委托工具                                     | Fresh/Fork、继续会话、模型选择与工作目录由提供方能力决定；子会话持久化；取消与清理由宿主管理；不是安全隔离                                                                                  | 指导委托前收益判断、Fresh/Fork、交接、复用与取消；不实现 Worker 池或递归配额系统                     | 源码/文档核对                                  |
| Team                   | `@deepseek-ai/dsh-agent-team`、`dsh-tool-agent-team`、`ctx.agentTeams`                                                                         | 基础组合通常挂载；根 Session 开启 Team 模式后可见任务工具与策略                   | 共享任务板归属根 Session；任务有所有者、依赖、修订与建议写入范围；判权与修订由宿主执行；不自动释放所有权的假设须以实际行为核对                                                              | 只在共享任务/依赖/所有权确有需要时使用；不建平行任务板、租约或心跳                                   | 源码/文档核对                                  |
| Workflow               | `@deepseek-ai/dsh-workflow`、`dsh-workflow-ptc`、`dsh-tool-workflow`                                                                           | 基础组合通常挂载；Preset 可隐藏工具                                               | 模型提交脚本与数据，引擎执行并归属到父 Agent；子代理数量与取消由宿主控制；调用方持有运行并负责清理；失败有明确停止原因                                                                      | 指导确定性并行、阶段与失败边界；不实现 Workflow 引擎，不提供缺乏复用证据的固定模板                   | 源码/文档核对                                  |
| Ralph                  | `@deepseek-ai/dsh-tool-ralph`、`dsh-experimental-ralph-bundle`                                                                                 | 实验性可选 bundle，通常默认关闭；配置示例 `maxRounds: 64`                         | 固定前台循环，每轮 Fresh 子代理只接收不可变目标、轮次、共享工作区和上一轮有界报告；要求用户明确要求 Ralph 式迭代；报告非独立认证                                                            | 仅在用户明确要求且当前可用时使用；普通长期任务优先 Goal；不自动启用或重建循环                        | 源码/文档核对                                  |
| Jobs 与持久终端        | `@deepseek-ai/dsh-jobs`、`dsh-tool-jobs`、`dsh-terminal`、`dsh-tool-terminal`                                                                  | Jobs 通常由基础组合提供；持久终端工具是可选挂载                                   | Job 状态与输出由宿主管理；后台任务、取消、完成通知与清理归宿主；终端会话持久于宿主进程/存储                                                                                                 | 指导使用真实 Job/终端状态、收集输出、取消与清理；不建后台进程管理器或 Watchdog                       | 源码/文档核对                                  |
| PTC                    | `@deepseek-ai/dsh-tool-registry-ptc`、`dsh-ptc-runtime`、`run_code`                                                                            | 由 Profile/Preset 选择；PTC 根把其他工具绑定为程序 SDK，模型只直接看到 `run_code` | 程序调用仍经过宿主的工具管线和权限；并发、超时、调用次数与失败传播由实际配置决定；PTCRoot 绑定的工具集合随作用域变化                                                                        | 指导批量确定性操作与证据保留；不把专业判断全部移入脚本，不实现执行循环                               | 源码/文档核对                                  |
| Timeline               | `@deepseek-ai/dsh-timeline`、`timeline_*` 工具                                                                                                 | 实验性可选插件，默认关闭；开启后通常替代 Todo 工具，也可配置为不替代              | 任务树、报告和讨论写入 Session 日志；定时报告可能额外调用模型并消耗 Token；展示性进度不等于交付完成                                                                                         | 启用时复用任务树规划多步骤工作、记录进展和验收证据；不另建进度系统，不用进度代替验收                 | 源码/文档核对                                  |
| Session Auto Resume    | `@deepseek-ai/dsh-session-auto-resume`                                                                                                         | 可选实验性 bundle，默认关闭；策略为 resume/ask/off                                | 标记载荷、恢复队列、恢复卡片由宿主管理；仅恢复被中断的普通会话，不自动恢复 Subagent；恢复消息只是继续请求                                                                                   | 指导恢复前查真实状态与副作用；不实现会话恢复或重启循环                                               | 源码/文档核对                                  |
| Session Query / Search | `@deepseek-ai/dsh-session-query`、`dsh-session-query-sqlite`、`dsh-tool-session-query`                                                         | 可选实验性 bundle；模型查询工具与 SQLite 后端按配置挂载                           | 只读；跨会话访问要求调用方与目标 `cwd` 精确一致；搜索排除当前会话并受结果上限限制；输出可由溢出策略管理                                                                                     | 指导定向召回旧结论与证据、核对版本和环境；不建证据数据库或自动监听用户会话                           | 源码/文档核对                                  |
| Worktree               | `@deepseek-ai/dsh-worktree`、`dsh-experimental-tool-worktree`                                                                                  | 可选 Change requests & worktrees bundle 或独立 bundle；工具随组合显隐             | 在 checkout 中创建/切换分支与工作树，退出后保留；受现有写入权限约束；不是安全沙箱                                                                                                           | 只在独立代码修改有隔离收益时使用；不自动为每个代理建 Worktree，不把它当权限隔离                      | 源码/文档核对                                  |
| Agent Preset           | `@deepseek-ai/dsh-agent-preset-registry`、`dsh-agent-preset`                                                                                   | Web/SDK 组合声明标准、PTC、Cordis、最小等预设；用户可覆盖                         | 预设是插件组合，不是安全沙箱；可替换提示词、技能发现与工具集；会话记录预设并固定组合；改变组合会使缓存前缀失效                                                                              | 不提供固定专业领域 Agent Preset，不重复注入 Core；保留为部署与权限选择                               | 源码/文档核对                                  |
| 权限、审批与沙箱       | `dsh-permission-presets`、`dsh-user-approval`、`dsh-sandbox*`、工具 Guard/Restrict、实验性 Auto Review                                         | 权限模式与审批由 Profile/会话选择；Auto Review 实验性默认关闭，并增加模型调用成本 | 权限、沙箱、审批与工具限制由宿主强制；提示词或 SKILL 不是权限提升依据；Auto Review 只审查工具调用，不替代用户授权                                                                           | 不修改权限配置、不绕过审批、不将只读文字描述成强权限；仅在需要专业判断时指导安全边界                 | 源码/文档核对                                  |
| 模型选择与 LLM         | `@deepseek-ai/dsh-llm`、Agent/Session 模型选择、Subagent 模型覆盖能力                                                                          | 模型路由由 Profile、凭据、工具与授权配置决定；不同提供方能力不同                  | 模型与能力、成本、并发限制由宿主和提供方决定；Craftwise 不维护模型路由表或凭据                                                                                                              | 指导按任务、能力、成本、上下文与实证选择；不创建模型路由器、不猜测模型或余额                         | 源码/文档核对                                  |
| 观察与诊断             | Inspector、Stats、Trajectory、Timeline 与原生 UI/命令                                                                                          | 随 Profile/插件启用；多数为可选                                                   | 观察数据来自 Session 与宿主运行状态；不产生第二套业务事实                                                                                                                                   | 优先复用原生 UI、Session、Goal/Team/Jobs 命令；不建管理面板，不增加重复命令包装                      | 源码/文档核对                                  |

## Craftwise 当前实际使用的宿主接口

- `ctx.systemPrompt.section()`：注册常驻 Core，并依靠宿主 effect 清理与退休说明。
- `ctx.skills.registerProvider()`：注册离线只读技能提供方；`list()` 返回元数据，`get()` 按配置加载正文。
- `ctx.on('loader/volatile-update', ...)`：在模块或项目目录配置变化时使技能目录失效；周期提醒仅监听模型步骤和相关消息来源，不读取业务正文或监听外部平台。
- Skill 周期提醒使用 Agent 模型流的开始事件统计进程内每 Agent 的实际模型步骤，通过 `agent/pre-step` 返回原生消息；通过结构化来源识别用户消息和原生目录。配置默认 40、0 禁用；当前目录的 Craftwise 模块全关时不提醒。计数不持久化，Agent 销毁或插件卸载时释放。
- 运行时只注入 `skills` 与 `systemPrompt` 两个必需服务；提醒按需查询可选工具和工作目录服务，缺失时跳过，不增加强制服务依赖。Goal、Team、Subagent、Workflow、Jobs、Terminal、Timeline、Session Query、Auto Resume、PTC、Worktree、Agent Preset 等均不由 Craftwise 注入或持有；缺失时基础 Core 与技能仍可工作，Agent 按指导降级。

插件不注册模型工具、命令、后台服务、数据库或调度器；Core 与技能正文只提供判断和行动指导，不构成能力存在的证明。

### 周期提醒的宿主限制

在 rc.4 源码中，`agent-loop` 的 `pre-step` 既用于普通续步，也可能用于结束前的最后检查；是否仍欠模型回复的 `turnEnds` 是循环内部状态。空消息可能属于任一情况，插入提醒会使原本结束的任务继续。因此 Craftwise 只在已有非空消息的步骤插入提醒，可能错过空消息工具续步。`agent.inject()` 虽不唤醒空闲 Agent，但在运行中入队可能延长当前轮次，不能用来绕过这一限制。

`llm/stream` 中的循环请求不可修改，没有找到支持的单请求临时注入接口；提醒使用原生消息，因而保留在会话历史中。原生 Skill 目录也在 `pre-step` 瀑布钩子的 `next()` 之后添加；Craftwise 使用前置监听器观察常规顺序的最终消息，但其他插件的前置监听或动态顺序可能影响同一步去重。Native 模式查询当前 Agent 可见的 `skill` 工具；PTC 通用工具接口只暴露程序入口，不暴露其绑定，无法可靠确认 Skill 可调用时跳过提醒。不会扫描完整历史或自行重建宿主执行状态。

## 经核查后未实施或取消的候选

- **运行时代码感知能力并注入工具/Goal/Team 清单**：当前 DSH 已按作用域向模型提供工具 schema、技能目录、Goal/Team/Plan 等策略；再注入会重复信息、扩大上下文并可能与 Preset/权限不一致，收益不足。
- **注册 Craftwise 专业 Agent Preset**：专业差异已由 SKILL 表达；预设是完整插件组合，新增预设会重复 Core、改变用户权限或绑定特定工具集，未证明比现有 Skill + 权限组合更可靠。
- **提供固定 Workflow 模板/调度器**：宿主已有模型编写 Workflow 与并行组合；没有稳定复用证据前不增加模板或引擎。
- **Hook 自动 Rearm Goal 或自定义 Goal Round Driver**：会绕过 DSH 的用户授权、暂停、Fork 与恢复语义；Craftwise 只指导正确使用原生机制。
- **全局工具 Guard 禁止 sleep 或长等待**：特定自动化编排可以按角色预设收紧前台等待并把长命令转入后台，但普通工程任务存在合法的等待与交互式命令；Craftwise 不能未经任务授权全局改变其他工具行为。优先复用宿主 Preset、项目配置与指导，不安装通用拦截器。
- **事件轮询、Webhook、常驻 Worker 池、独立任务队列/任务库、进度系统、会话恢复、权限与沙箱**：属于本任务明确排除的基础设施。DSH 提供相关基础原语，但不等于 Superagent 的完整实现；Craftwise 不自行补建这些平台层能力（具体差异见下节）。

## Superagent 参考取舍

参考提交 `8c32a9dc5d72c033816c6a8110b37f40cf94fba4`。核查了其角色预设与工具限制、System Prompt 组合与版本、Mandate/授权复核、原请求保留、Worker/Orchestrator 分工、后台与恢复、工作区准备、交付与沟通、Model Surface 测试和 Cordis 资源清理。

- **吸收为 Craftwise 方法**：保留原始请求与授权范围；恢复前核对真实状态和副作用；任务/策略/权限变化时复核受影响工作；不把未完成或草稿说成 ready；后台工作未结算不报告等待或完成；独立委托和协调者不重复调查；Cordis effect 清理与模型可见面结构验证；视觉改动保留真实改前/改后证据。
- **保留为宿主/部署选择**：角色工具集、前台等待阈值、Agent Preset、模型选择和权限组合；Craftwise 提供选择指导与降级，不硬编码岗位、沙箱或权限。
- **不迁移**：GitHub/飞书轮询与订阅、Ticket/Mandate 数据库、独立 Orchestrator/Worker 运行时、常驻 Worker 池、通用任务队列/进度系统、业务管理面板、Prompt 编辑与版本库、自动合并行数阈值、全局 full-access 和自带权限系统。不迁移不等于 DSH 已提供 Superagent 的等价实现，详见下表。
- **不照搬的测试方式**：Superagent 对模型可见文本、词表和角色预算有专门断言；Craftwise 按任务要求以结构、注册、引用、生命周期与公开接口为主，避免把自然语言指导当作固定程序协议。语义收益仍由独立行为评测判断。

### 与 DSH 原生能力的对应关系

| Superagent 能力     | DSH 当前实际提供                                                                                                                                                                                                | 差异与 Craftwise 取舍                                                                                                                                                                                                                                   |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 常驻 Worker 池      | `dsh-subagent` 提供持久化、可继续对话的本地子 Agent 会话，并按子 Agent 树限制活跃容量（`maxActiveSubagents`，默认 8）；达到容量时拒绝新创建或冷恢复，不排队                                                     | 没有预先创建的空闲 Worker 池，也没有跨任务共享池；空闲且有 inbox 输入的 child 可以驻留。Craftwise 只指导按需委派与复用，不建 Worker 池                                                                                                                  |
| 通用任务队列        | Session inbox（`followup`/`steer`）、`dsh-jobs` 的后台命令任务、`dsh-schedule` 的持久化定时指令投递、Team 任务板、Workflow/Goal 轮次；Schedule 内部有管理/投递 FIFO                                             | 没有通用的业务任务队列或持久 effect queue；Jobs 属于进程内后台执行，随宿主进程结束，Schedule 不是通用任务调度器。Craftwise 不实现独立队列                                                                                                               |
| 管理面板            | Web/Desktop 的 Session panel（Environment、Jobs、Subagent、Team、Timeline 等）、Plugins、Settings、Automation、Goal/Team UI、Trajectory、Stats、Session Inspector；插件可通过公开扩展点注册设置页和 Client 面板 | 有原生管理 UI 和扩展点，但没有 Ticket/Mandate 业务对象的现成面板；Craftwise 不建独立管理面板                                                                                                                                                            |
| Prompt 编辑与版本库 | System Prompt 分节与作用域覆盖、Agent Preset、persona 配置、文件型 Skills、带 revision 的 Settings 表单，以及 Session 中 Prompt 变更记录与 Trajectory 查看                                                      | System Prompt 文本来自部署配置/插件组合，没有最终用户 Prompt 编辑 API；Agent Preset 页面只读，预设通过 bundle/Creator 编辑；没有 Superagent 式的 Prompt 草稿、preview、历史版本、恢复与 override base 版本库。Craftwise 继续使用静态技能与 DSH 原生组合 |

## 兼容性与验证边界

- 开发锁文件使用 `0.3.0-rc.5`；CI 覆盖 `0.3.0-rc.1` 至 `rc.5`，以及精确声明的 `0.4.0-alpha.1` 和 `0.4.0-rc.1`。后两组分别使用 Cordis、Loader、Schemastery 的 `4.2.2-alpha.3` / `1.2.2-alpha.3` / `3.20.2-alpha.3` 和 `4.3.0` / `1.3.0` / `3.21.0`。RC.1 的 `dsh-llm` 发布声明重复导出 `MessageSourceMap`，宿主端构建跳过声明文件内部检查，仍严格检查 Craftwise 源码。
- 宿主集成测试验证 Craftwise 的 System Prompt、Skill Provider、项目目录配置、提供方优先级、重复加载清理与模型可见面；真实 AgentLoop 与模拟模型还验证原生目录、步骤计数、请求重试及正常结束不多发请求。alpha.1 的重试决策改用 `agent/request-finish`；只有测试夹具需要适配，Craftwise 不注册重试决策，不接管宿主的重试策略。
- Goal、Subagent、Team、Workflow、Ralph、Jobs、Terminal、Timeline、Auto Resume、Session Query、PTC、Worktree、Agent Preset 的语义来自对应版本包文档/源码核对；本仓库测试没有启动这些可选插件的完整运行组合，也不把文档核对表述为运行验证。
- 未验证：完整 DSH 离线安装、真实模型行为效果、PTC 模式下真实会话行为、压缩后原生目录重新注入的真实循环、各可选插件在实际 Profile 中的挂载组合、浏览器设置页交互。行为评测方案见 [test/evaluation.md](../test/evaluation.md)。

## 参考文献与来源

- DSH `0.3.0-rc.4` 包内 `docs/architecture.md`、`docs/tool-catalog.md`、`docs/subsystems/`、各包 README 与 `src/` 类型/实现；npm 发布标签与 GitHub 标签 `dsh-v0.3.0-rc.4`。
- DSH [`0.3.0-rc.5`](https://registry.npmjs.org/@deepseek-ai/dsh/0.3.0-rc.5)、[`0.4.0-alpha.1`](https://registry.npmjs.org/@deepseek-ai/dsh/0.4.0-alpha.1) 和 [`0.4.0-rc.1`](https://registry.npmjs.org/@deepseek-ai/dsh/0.4.0-rc.1) 的发布清单及对应宿主包。
- Craftwise `skills/craftwise-collaboration/references/native-execution.md`：面向 Agent 的选择与使用策略，不复述完整 API 手册。
