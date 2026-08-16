# Jarvis 中台

> 一个面向工程团队的 AI 工作台：用户只需要和一个窗口对话，主脑 Agent 会把任务拆解、派发给合适的业务 Agent，并把执行过程和结果实时汇总回来。

![Jarvis AI 中台架构](./docs/architecture.svg)

Jarvis 由 Node.js + TypeScript 网关和 React + Vite 控制台组成，底层运行 `sema-core@2.0.11`。默认无需模型配置即可使用演示模式；接入兼容 Anthropic / OpenAI 的模型后，可以切换到真实 Agent 执行。

## 为什么是 Jarvis

- **一个入口**：统一聊天窗口承载对话、任务状态、工具活动、权限审批和配置。
- **清晰的职责边界**：主脑负责理解和调度，业务 Agent 负责在自己的工具白名单和工作目录中执行。
- **可控的自动化**：权限档位、后台任务、MCP 服务、DAG 依赖和 AgentPool 隔离都可以配置。
- **可演进**：自演化面板可以记录运行事件、生成改进提案，并在人工确认后应用或回滚。

## 功能

- 统一对话窗口，主脑自动拆解任务并通过 `sub_agent` 派发。
- 内置研发、数据、知识三个业务 Agent，可在网页设置中增删改。
- 多会话管理：创建、切换、删除会话；会话上下文由 `sema-core` 持久化。
- 后台任务：长任务可后台执行，调度台实时显示任务列表并支持停止。
- AgentPool：每个业务 Agent 由独立工作进程执行，工作目录相互隔离。
- DAG 调度：支持带依赖关系的并行任务编排，依赖结果自动注入后续任务。
- 权限审批：支持单次授权、永久授权、拒绝；支持 Ask / AutoEdit / AutoRun / Bypass 档位。
- MCP 接入：网页设置中可添加 stdio / sse / http MCP 服务。
- 演示模式：无模型配置时自动回退，可体验完整调度流。

## 界面与执行流

控制台包含三块工作区：左侧是会话、模式和设置，中间是主对话流，右侧是 Agent 调度与工具活动。长任务可以转入后台，DAG 节点会按照依赖关系执行并把结果注入后续节点。

```text
用户消息 -> 主脑 Agent -> sub_agent / AgentPool -> 工具与 MCP
     ^                                      |
     +------ 事件流 / 权限 / 结果汇总 ------+
```

## 快速开始

### 环境要求

- Node.js 18+（推荐 Node.js 20 LTS）
- npm 9+

```bash
npm install
npm run dev
```

- Web：http://localhost:5173
- 网关：http://localhost:18788
- WebSocket：ws://localhost:18788/ws

启动后打开 <http://localhost:5173>。首次使用可以直接体验演示模式；若要启用真实模型，在网页左侧设置中填写 provider、model、Base URL、API Key 和 adapter，保存后点击“启用真机模式”。配置写入 `server/model-config.json`，该文件已被 `.gitignore` 排除。

也可以通过环境变量启动真实模式：

```bash
cp server/.env.example server/.env
# 编辑 server/.env，至少填写 SEMA_USE_CORE=1 和模型配置
npm run dev
```

## 常用命令

```bash
npm run dev          # 同时启动 server 与 web
npm run build        # 构建 server 与 web
npm run start        # 生产模式启动 server（托管 web/dist）
npm run test:smoke   # API 冒烟测试（需服务已启动）
```

## API

- `GET /api/health`：运行模式与会话。
- `GET/POST /api/sessions`、`POST /api/sessions/activate`、`DELETE /api/sessions/:id`：多会话。
- `GET /api/tasks`、`POST /api/tasks/:id/stop`：后台任务。
- `GET/POST /api/dag/runs`、`GET /api/dag/runs/:id`、`POST /api/dag/runs/:id/stop`：DAG 调度。
- `GET/POST /api/settings`、`/api/settings/model`、`/api/settings/mode`、`/api/settings/permission`：配置。
- `GET/POST /api/mcp`、`DELETE /api/mcp/:name`、`POST /api/mcp/:name/tools`：MCP。
- `GET/POST /api/agents/config`、`DELETE /api/agents/config/:name`：业务 Agent 管理。
- `GET /api/evolution`、`POST /api/evolution/run`：查看事件摘要与生成自演化提案。
- `POST /api/evolution/proposals/:id/apply|reject`、`POST /api/evolution/rollback`：审批或回滚提案。

WebSocket 地址为 `ws://localhost:18788/ws`，消息和 Agent 活动以事件流形式推送到前端。

## 业务 Agent

默认注册三个角色：

| Agent | 用途 | 典型能力 |
| --- | --- | --- |
| `dev-agent` | 研发 | 搜索代码、编辑文件、运行命令 |
| `data-agent` | 数据 | 查询、分析、报表和 MCP 数据源 |
| `wiki-agent` | 知识库 | 检索、问答和文档沉淀 |

可以在设置面板中增删改 Agent 的名称、描述、提示词、模型和工具白名单。

## 目录

```text
jarvis/
├── server/       Node + TypeScript 网关
├── web/          React + Vite 单窗口前端
├── scripts/      冒烟测试
└── docs/         README 配图与项目文档
```

## 相关项目

- [Sema Code Core](https://github.com/midea-ai/sema-code-core)：Jarvis 使用的事件驱动 Agent 核心引擎。
- [SemaClaw](https://github.com/midea-ai/SemaClaw)：可复用的 Agent 工程框架。

## 安全提示

- 不要把 API Key 写入 Git 跟踪文件或提交信息。
- 真实模式下建议从 `Ask` 或 `AutoEdit` 权限档位开始，再按工作流逐步放宽。
- MCP 服务和自定义 Agent 的工具白名单应按最小权限配置。

## License

许可证条款尚未在本仓库中声明；在生产或对外分发前，请先补充根目录的 `LICENSE` 文件。
