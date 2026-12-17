# Craftwise · dsh-craftwise

**Think deeper. Build better. Evolve wisely.** 深度思考，精良构建，智慧演进。

AI-native Software Engineering Toolkit · 面向 AI 时代的软件工程基础设施。Human-led, AI-driven Engineering：人决定目标和关键取舍，Agent 负责调查、设计、实现和举证。

## 使用

目标宿主 DSH 0.3.0-rc.2。源码目录先用 Node.js 26 和 npm 执行 `npm ci`、`npm run check`，再在 DSH **插件 → 添加插件** 选择项目绝对目录。使用发布包不需要编译。目录安装依赖该目录持续存在。启停、移除与配置通过宿主管理，影响当前配置档而非单一对话。更换源码后重新构建并重新加载，开新会话确认。

试问：“两人同时抢最后一个名额，报名成功后邮件偶尔丢失，需要拆服务吗？”检查 Agent 是否区分名额事务和通知交付。也可明确要求加载 `craftwise-architecture`。插件提供判断依据，不执行自动审查、门禁、下载或授权操作。

## 模块

配置项 `modules` 和 `projects` 均默认空，所有模块默认启用。技能名是 `craftwise-` 加下表键名。原生插件配置对象示例（不是仓库配置文件）：

```json
{
  "modules": { "frontend": false },
  "projects": {
    "/work/console": { "frontend": true, "delivery": false }
  }
}
```

| 键 | 适用判断 |
| --- | --- |
| product | 真实需求、Grill、生命周期与验收反例 |
| architecture | 模块所有权、数据、事务与异步失败 |
| development | 实现、根因、局部重构与兼容清理 |
| design | 产品体验、信息架构、UI/UX、视觉、交互、内容与设计评审 |
| frontend | 组件、状态、数据交互、样式、性能与目标平台验证 |
| quality | 测试价值、差异审查、共享门禁 |
| knowledge | 项目接入、权威知识和过时内容治理 |
| research | 适用版本、证据可信度、选型实验 |
| security | 信任边界、资源授权与执行安全 |
| delivery | 依赖、构建、诊断、迁移与恢复 |
| collaboration | 分工、上下文、工作区与提交 |

Product、Design、Frontend 是独立专业能力，不是必须依序执行的开发流程。Product 决定价值和业务规则，Design 推导用户体验（无需已选技术栈），Frontend 负责工程实现。按实际任务调用技能，不默认加载全部。原先放在 Frontend 的设计知识现在归 Design；两者分别配置。如果此前关闭 frontend 是为了关闭全部界面相关专业知识，请按需同时关闭 design；新模块与其他模块一样默认开启，不引入旧键联动或迁移层。

显式项目布尔值覆盖全局；按本地绝对 cwd 的规范化路径逐级查找已配置的祖先目录，每个模块取最近的显式值，未设置项继续继承。不会匹配同前缀的兄弟目录，不解析符号链接，不推断 Git 仓库根或独立工作树身份。独立工作树需要单独配置。无目录或显式指定 host 的查询只取全局值。模块开关控制本插件目录与读取，不是访问控制；同名外部技能、已加载的历史消息和其他提供方不受控制。项目约束放项目 AGENTS.md，不从仓库执行配置。

验证示例：把路径换成真实工作目录，保存后新开会话。该目录及未单独覆盖的子目录应能加载 `craftwise-frontend` 但看不到 `craftwise-delivery`；在无匹配祖先的目录则相反。子目录仅覆盖某个模块时，其余继承父目录。删除项目覆盖恢复上一级或全局值；关闭全部专业模块仍保留 Core，停用整个插件才移除 Core。

## 运行边界与维护

一个 Host 插件注册 Core 与一个原生技能提供方。标准主、子作用域读全局层，不复制每个 Agent 的注册；自定义预设若替换提示词、遮蔽同名技能或移除技能工具，不能保证同等可见性。专业规则随技能摘要进入目录，正文只在调用时进入上下文，详细参考从技能资源目录按需读取。安装后离线可用；稳定专业知识随包提供，按需读取；动态技术资料按目标版本查询，不能替代真实环境验证。原则是行为引导，不是强制策略。

提交前首选 `npm run check`（严格编译后测试）。单独 `npm test` 针对已有产物运行真实服务测试，改过 TypeScript 后须先 `npm run build`，否则可能测到旧代码。`npm pack` 生成发行包。新增模块需同步源码中的 domains 与技能目录；头部按 name、description 顺序各占一行，摘要同时表达适用问题和关键规则。升级宿主时复核作用域、缓存、打包资源、优先级与配置投影。

源码仓库中用 `npm run -s measure -- <评估会话文件> ...` 离线核对步骤、工具结果和用量，口径见源码中的 `test/evaluation.md`。此入口不随插件运行，不监听日常会话。

已知取舍：注册时读取技能文件提取摘要，不缓存正文，调用时重新读文件。安装目录视作同版本的整体，更新后须重新加载；若知识规模明显增加或出现启动瓶颈，再考虑构建期生成索引。目录匹配以宿主提供的路径为准，不推断仓库根。技能触发与执行质量仍取决于模型，不保证自动命中或得到正确决策。

## 许可证

Craftwise 自有代码与知识采用 [MIT 许可证](LICENSE)。第三方参考保留其各自许可证、作者和固定上游修订，独立适用，不因随包分发改为 MIT：

| 本地资源 | 许可 |
| --- | --- |
| [Product：领域建模与 Grill](skills/craftwise-product/references/community/index.md) | MIT |
| [Architecture：深模块设计](skills/craftwise-architecture/references/community/index.md) | MIT |
| [Development：复杂缺陷诊断](skills/craftwise-development/references/community/index.md) | MIT |
| [Design：信息架构、交互](skills/craftwise-design/references/interaction.md)及[视觉、内容](skills/craftwise-design/references/visual-content.md) | MIT |
| [Quality：测试设计](skills/craftwise-quality/references/community/index.md) | MIT |
| [Quality：Google 代码审查](skills/craftwise-quality/references/community/google-review/index.md) | CC BY 3.0 |
| [Knowledge：Diátaxis](skills/craftwise-knowledge/references/community/diataxis/index.md) | CC BY-SA 4.0 |
| [Security：OWASP](skills/craftwise-security/references/community/owasp/index.md) | CC BY-SA 4.0 |

各索引是来源、许可、调整和适用范围的权威入口。本表仅导航，不重复维护上游修订。第三方参考不是注册技能，不自动执行、不运行时同步。稳定且有独立价值、许可明确的知识优先内置；重复知识或不能再分发的材料以独立方法归纳或出处处理；动态官方技能、API、标准版本、工具配置和漏洞信息按需查证。维护时比较上游实际差异，核对许可及冲突，更新本地索引并验证打包与引用。无必要不添加资源，避免把插件变成资料镜像。不随包分发外部工具或品牌资产。
