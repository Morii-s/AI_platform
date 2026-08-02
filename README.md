# Jarvis 中台

AI 中台单窗口控制台：主脑 Agent 调度业务 Agent，全部运行在 `sema-core@2.0.11` 之上。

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

## 快速开始

```bash
npm install
npm run dev
```

- Web：http://localhost:5173
- 网关：http://localhost:18788
- WebSocket：ws://localhost:18788/ws

首次使用在网页左侧设置中填写模型配置并保存，然后点击“启用真机模式”。模型配置保存在 `server/model-config.json`，已被 `.gitignore` 排除。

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

## 目录

```text
jarvis/
├── server/       Node + TypeScript 网关
├── web/          React + Vite 单窗口前端
└── scripts/      冒烟测试
```
