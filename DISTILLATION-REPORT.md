# 社区精华蒸馏报告 — 26 仓库 × 2,130 资产

> 蒸馏日期：2026-02-20
> 数据源：26 个 GitHub 仓库（git clone --depth 1）
> 解析管道：distill.mjs → 4 并行 AI Agent 深度分析
> 路径：D:/ai/distillery/

## Executive Summary

从 26 个高星仓库（总计 200K+ stars）中提取 **1,350 Skills、294 Rules、435 Agents、51 CLAUDE.md**，经去重聚类后与我们当前武器库交叉比对。核心发现：

1. **我们在元工具（meta-tooling）上领先社区** — skill-judge、hunt、knowledge-evolution 无社区对标
2. **我们在领域技能（domain skills）上严重落后** — 安全(67)、前端(56)、数据库(41)、DevOps(27) 领域零覆盖
3. **我们在 Agent 架构上领先** — 三层 Command/Agent/Skill 架构仅 2/435 个社区 Agent 实现
4. **我们在 CLAUDE.md 设计上领先** — 三体架构、MEMORY.md 状态机仅 4% 社区覆盖
5. **最大机会** — 采用社区三层模型策略（opus=思考, sonnet=执行, haiku=维护）

---

## 一、Skills 蒸馏（1,350 → Top 10 必备）

### 数据概览

| 指标 | 值 |
|------|---|
| 总 Skills | 1,350（去重后） |
| 功能主题 | 27 个 |
| 跨仓库共识 Skills | 38 个（2+ 独立仓库出现） |
| 我们当前 Skills | ~20（12 手动 + 8 superpowers）|
| 我们独有（社区无对标）| 5 个（skill-judge, context7, hunt, agent-browser, knowledge-evolution）|

### 类别分布

| 类别 | 社区数量 | 我们覆盖 | 差距 |
|------|---------|---------|------|
| AI/ML/LLM | 107 | 部分（rag, deep-research）| 中 |
| 测试 | 80 | 部分（TDD superpower）| 低 |
| 安全 | 67 | **零** | **关键** |
| 架构/设计 | 67 | 部分（planning superpower）| 中 |
| 前端 | 56 | 零 | 高 |
| 元工具 | 55 | **强** | — |
| Java 生态 | 46 | 零 | 低（非我们领域）|
| 数据库 | 41 | 零 | 高 |
| 后端/API | 39 | 零 | 中 |
| 云平台 | 37 | 零 | 中 |
| DevOps | 27 | 零 | 高 |
| Git 工作流 | 27 | 零 | 中 |

### Top 10 必备 Skills（按独特价值排序）

| # | Skill | 来源 | 星数 | 为何必备 |
|---|-------|------|------|---------|
| 1 | **security-review** | everything-claude-code + Trail of Bits | 48.6K | 跨仓库共识，我们零安全能力，67 个社区 Skills 验证需求 |
| 2 | **team（多 Agent 编排）** | oh-my-claudecode | 6.8K | 5,675 词 N-Agent 协调，我们 dispatching superpower 原始 |
| 3 | **prompt-factory** | claude-code-skill-factory | 518 | 4,525 词系统化提示工程，是"元 Skill 乘数" |
| 4 | **systematic-debugging** | 跨仓库共识 | — | 结构化根因分析树 + 二分定位 + 假设驱动调试 |
| 5 | **git-workflow** | 多仓库综合 | — | 提交规范 + PR 流程 + 分支管理，消除日常摩擦 |
| 6 | **python-patterns** | everything-claude-code | 48.6K | 106 个标题，最密集的语言模式 Skill |
| 7 | **strategic-compact** | everything-claude-code | 48.6K | 检查点时机 + 信息分诊 + 上下文窗口优化 |
| 8 | **database-patterns** | 跨仓库共识 | — | 41 个社区 Skills，查询优化/N+1/索引/连接池 |
| 9 | **continuous-learning** | 跨仓库共识 | — | 结构化反馈循环 + Skill 进化追踪 |
| 10 | **docx/xlsx** | anthropics/skills（官方）| 72.2K | 官方 Anthropic 技能，文档生成零依赖 |

### 关键洞察

> **我们的设定是"元工具主导"** — 擅长发现/创建/评审/管理 Skills，但**领域实质薄弱**。社区恰好相反：领域技能丰富但元工具匮乏。最优策略是利用我们强大的元工具管道系统性吸收社区最佳领域 Skills。

---

## 二、Rules 蒸馏（294 → Top 10 模式）

### 数据概览

294 条 Rules 去除语言翻译后约 **120 条独特规则**，聚类为 16 个主题。

### 与我们 5 条 Rules 的差距

| 差距 | 社区覆盖 | 严重度 |
|------|---------|--------|
| **安全检查清单** | 10 条规则：预提交安检门、密钥管理、XSS/CSRF/SQLi 防护 | **高** |
| **Git 提交/PR 规范** | 6 条规则：conventional commits、PR 流程、分支命名 | 中 |
| **文件大小限制** | 5+ 仓库："200-400 行典型，800 行上限" | 中 |
| **边界情况测试清单** | 2 仓库："empty, null, boundary, async, concurrent, large" | 中 |
| **代码级错误处理** | "逐层显式处理，友好用户消息，详细服务端日志" | 中 |
| **输入边界校验** | "系统边界处校验所有用户输入，Zod schema，快速失败" | 中 |
| **模式切换** | dev/research/review 三种模式不同行为和工具偏好 | 中 |

### 我们的独有优势（社区无对标）

- **3-Strike 错误升级协议** — 无社区仓库有分级错误升级
- **量化置信度门控**（90/70/<70 阈值）— 社区最接近是 Karpathy "Think Before Coding"（弱得多）
- **结构化 Agent 交接协议** — 无社区仓库有正式交接文档
- **Lead 纪律 + 反偏离检测** — 独有

### Top 10 待采纳规则模式

| # | 模式 | 添加位置 | 具体文本 |
|---|------|---------|---------|
| 1 | 预提交安全清单 | 新建 `security-gate.md` | 8 项清单：无硬编码密钥、输入校验、参数化查询、错误消息不泄露… |
| 2 | Conventional Commits | `coding.md` 新增 Git 纪律 | `<type>: <desc>`，类型：feat/fix/refactor/docs/test/chore/perf/ci |
| 3 | 文件大小限制 | `coding.md` Simple > Clever | "200-400 行典型，800 行上限。按功能/领域组织，非按类型" |
| 4 | 边界测试清单 | `coding.md` Testing | "必测：empty/null/boundary/async/concurrent/large/malformed" |
| 5 | 手术式变更 | `coding.md` Golden Rules | "改最少必要的。修 1 文件不重构 5 个。补丁中的范围蔓延是回归 #1 原因" |
| 6 | 先想后写 | `confidence-gate.md` | "显式陈述假设。多种解读时呈现所有选项。简单方案先提出" |
| 7 | BDD 测试结构 | `coding.md` Testing | "#given(setup) #when(action) #then(assertion)，每测试一个逻辑断言" |
| 8 | 代码级错误处理 | `error-discipline.md` | "逐层显式处理。用户：友好消息。服务端：详细上下文日志。Wrap with context" |
| 9 | 上下文模式切换 | `confidence-gate.md` | "Dev: code first, Edit/Write; Research: read widely, Grep/Read; Review: read then comment" |
| 10 | No-Any TS 纪律 | `coding.md` | "NO any 无注释。prefer unknown。exported 函数显式返回类型" |

---

## 三、Agents 蒸馏（435 → 架构模式）

### 数据概览

435 个 Agent 来自 18 个仓库，聚类为 25 个角色类别。

### 社区模型选择共识

```
opus:    47.4%  — 思考者（架构师、规划器、安全审计）
sonnet:  17.5%  — 执行者（审查员、调试器、测试器）
haiku:    6.2%  — 维护者（文档更新、观察器、记忆更新）
```

### 三层模型策略（最高价值模式）

| 层 | 模型 | 角色 | 工具限制 |
|----|------|------|---------|
| THINK | opus | 架构师、规划器、编排器 | **只读** [Read, Grep, Glob] |
| DO | sonnet | 审查员、调试器、测试器、实现者 | **审查** [+Bash] 或 **完整** [+Write,Edit] |
| MAINTAIN | haiku | 文档、观察器、记忆更新 | 完整（但低成本） |

### 工具限制三梯队（安全架构）

| 梯队 | 工具 | 用于 |
|------|------|------|
| 只读 | Read, Grep, Glob | 架构师、规划器 |
| 审查 | + Bash | 代码审查员（可运行检查，不可修改）|
| 完整 | + Write, Edit | 实现者、测试器、文档更新 |

### Top 10 待采纳 Agent

| # | Agent | 模型 | 价值 |
|---|-------|------|------|
| 1 | **observer**（后台模式检测）| haiku | 持续运行，从会话中学习模式，创建"本能"。唯一后台 Agent |
| 2 | **claude-md-guardian**（自愈配置）| haiku | 自动维护 CLAUDE.md，会话边界和里程碑后触发 |
| 3 | **planner**（只读规划）| opus | 任务分解，只读强制，匹配 Lead 纪律 |
| 4 | **code-reviewer**（只读审查）| sonnet | git diff + lint，无 Write/Edit = 安全自动审查 |
| 5 | **conductor-validator**（元验证）| opus | 验证其他 Agent 产出的一致性和完整性 |
| 6 | **doc-updater**（代码地图）| haiku | 最便宜模型做机械文档工作 |
| 7 | **tdd-orchestrator** | opus | 编排红-绿-重构全流程 |
| 8 | **build-error-resolver** | sonnet | 构建失败时手术式修复 |
| 9 | **security-reviewer** | sonnet | 代码变更自动安全扫描 |
| 10 | **context-manager** | opus | 上下文窗口优化和渐进加载 |

### 社区生态中的空白（我们的机会）

| 空白 | 占比 | 机会 |
|------|------|------|
| 记忆/状态 Agent | 4/435 (0.9%) | 我们的 memory-updater 已领先 |
| Skill 感知 Agent | 2/435 (0.5%) | 我们的三层架构已差异化 |
| 后台 Agent | 3/435 (0.7%) | observer 模式几乎无人实现 |
| 验证 Agent | 4/435 (0.9%) | 元质量完全空白 |

---

## 四、CLAUDE.md 蒸馏（51 → 最佳实践）

### 社区 CLAUDE.md 节结构频率

| 节 | 出现率 | 我们有？ |
|----|--------|---------|
| 构建/测试命令 | **81%** | **无** ← 最大差距 |
| 代码风格 | **77%** | 在 rules/coding.md |
| 项目概述 | 53% | **无** ← 冷启动风险 |
| 项目结构 | 47% | 有（索引表）|
| 架构 | 32% | 有（三体架构）|
| Git 工作流 | 17% | 有（约定节）|
| 安全/红线 | 4% | **领先** |
| 记忆/状态管理 | 4% | **领先** |
| Agent 行为规则 | 9% | **领先** |

### 社区最佳实践共识（3+ 仓库一致）

1. **BP-1**：以可复制粘贴的构建/测试命令开头（81%）
2. **BP-2**：显式代码风格节用要点而非散文（77%）
3. **BP-3**：项目结构用 tree 图（47%）
4. **BP-4**：一致的标题层级（H1→H2→H3）
5. **BP-5**：可执行优于描述性（命令是字面字符串）
6. **BP-6**：单测运行命令含路径模式

### 社区反模式（避免）

1. ~~CLAUDE.md 当任务清单~~ — 应该是无时效项目上下文
2. ~~无结构超长散文~~ — 26KB 的散文浪费上下文窗口
3. ~~复制 README 内容~~ — CLAUDE.md 给 AI，README 给人
4. ~~Emoji 在标题中~~ — 3+ 仓库明确反对

### 我们的改进建议

**添加（~5 行成本）：**
- 1 行项目概述（冷启动用）
- 2 行 Quick Facts（技术栈、平台）
- 2 行关键命令

**保持不变：**
- 50 行约束（社区甜蜜点验证：1.5-5KB）
- 三体架构（仅 4% 社区有类似）
- 红线节（仅 4% 社区有）
- 唤醒纪律 + MEMORY.md（仅 4% 社区有）

---

## 五、综合行动计划

### 优先级 1 — 立即可做（纯文件编辑）

| 行动 | 文件 | 工作量 |
|------|------|--------|
| 新建安全门规则 | `.claude/rules/security-gate.md` | 新建 |
| coding.md 增加 Git 纪律 + 文件大小 + 测试清单 | `.claude/rules/coding.md` | 编辑 |
| error-discipline.md 增加代码级模式 | `.claude/rules/error-discipline.md` | 编辑 |
| CLAUDE.md 增加项目概述 + 命令 | `CLAUDE.md` | 编辑 |

### 优先级 2 — 新建 Agent（中等工作量）

| Agent | 模型 | 工具 | 用途 |
|-------|------|------|------|
| observer | haiku | Read, Grep, Glob | 后台模式学习 |
| code-reviewer | sonnet | Read, Grep, Glob, Bash | 自动代码审查 |
| config-guardian | haiku | Read, Write, Edit, Grep, Glob | CLAUDE.md/MEMORY.md 自愈 |

### 优先级 3 — 吸收社区 Skills（需审判流程）

按 Top 10 排序：security-review → team → prompt-factory → systematic-debugging → git-workflow → python-patterns → strategic-compact → database-patterns → continuous-learning → docx/xlsx

### 不采纳（明确排除）

- 语言特定规则（Go/Python/TS 格式化）→ 交给 linter
- 静态 Agent 目录（9 个固定 Agent）→ 我们的动态派发更灵活
- 80% 覆盖率硬门控 → 适合指南，不适合硬性门控
- 模板化 CLAUDE.md（Yeachan-Heo `[CUSTOMIZE]` 占位符）→ 我们是实战配置非模板

---

## 六、蒸馏器基础设施

| 资产 | 路径 | 说明 |
|------|------|------|
| 蒸馏脚本 | `D:/ai/distillery/distill.mjs` | git clone → parse → JSON 输出 |
| 原始数据 | `D:/ai/distillery/raw/` | 26 仓库浅克隆（13K+ 文件）|
| 结构化输出 | `D:/ai/distillery/output/` | skills.json / rules.json / agents.json / claude-md.json / summary.json |
| 本报告 | `D:/ai/distillery/DISTILLATION-REPORT.md` | 本文件 |

可随时 `node distill.mjs --fetch --parse` 重新拉取和解析，7 天缓存自动跳过。
