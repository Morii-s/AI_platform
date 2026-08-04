import 'dotenv/config';
import fs from 'node:fs';
import http from 'node:http';
import type { IncomingMessage } from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer, WebSocket } from 'ws';
import { CoreAdapter } from './core.js';
import { DemoAdapter } from './demo.js';
import { ClientEvent, ServerEvent, SessionAdapter } from './types.js';
import { loadModelSettings, ModelSettings, saveModelSettings, toPublicModelSettings } from './modelSettings.js';
import { AgentPool } from './agentPool.js';
import { DagScheduler } from './dagScheduler.js';
import { EvolutionManager } from './evolution/EvolutionManager.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 18788);
const USE_CORE = process.env.SEMA_USE_CORE === '1';

let adapter: SessionAdapter = USE_CORE
  ? await createCoreAdapter()
  : new DemoAdapter('session-001');
const clients = new Set<WebSocket>();
let detachAdapter: (() => void) | null = null;
const evolution = new EvolutionManager();

function attachAdapter(): void {
  detachAdapter?.();
  detachAdapter = adapter.attach(event => {
    void evolution.recordServerEvent(event, adapter.sessionId);
    clients.forEach(ws => {
      if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(event));
    });
  });
}

attachAdapter();

const agentPool = new AgentPool();
const dagScheduler = new DagScheduler(agentPool, process.env.SEMA_WORKING_DIR || process.cwd());

async function createCoreAdapter(): Promise<SessionAdapter> {
  try {
    return await CoreAdapter.create('session-001', process.env.SEMA_WORKING_DIR || process.cwd());
  } catch (error) {
    console.error('[jarvis] sema-core 初始化失败，回退到演示模式:', error);
    return new DemoAdapter('session-001');
  }
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || '/', `http://${req.headers.host}`);
  if (url.pathname === '/api/health') {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ ok: true, mode: adapter.mode, sessionId: adapter.sessionId }));
    return;
  }
  if (url.pathname === '/api/agents') {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ agents: adapter.getAgents() }));
    return;
  }
  if (url.pathname === '/api/evolution' && req.method === 'GET') {
    try {
      json(res, 200, await evolution.getSummary());
    } catch (error) {
      json(res, 500, { ok: false, error: error instanceof Error ? error.message : '进化信息读取失败' });
    }
    return;
  }
  if (url.pathname === '/api/evolution/run' && req.method === 'POST') {
    try {
      const result = await evolution.runReflection();
      json(res, 200, { ok: true, ...result });
    } catch (error) {
      json(res, 500, { ok: false, error: error instanceof Error ? error.message : '进化反思失败' });
    }
    return;
  }
  if (url.pathname.startsWith('/api/evolution/proposals/') && req.method === 'POST') {
    try {
      const parts = url.pathname.split('/');
      const proposalId = decodeURIComponent(parts[4] || '');
      const action = parts[5];
      if (!proposalId) throw new Error('缺少提案 ID');
      if (action === 'apply') {
        json(res, 200, { ok: true, proposal: await evolution.applyProposal(proposalId) });
      } else if (action === 'reject') {
        json(res, 200, { ok: true, proposal: await evolution.rejectProposal(proposalId) });
      } else {
        throw new Error('未知进化提案操作');
      }
    } catch (error) {
      json(res, 400, { ok: false, error: error instanceof Error ? error.message : '进化提案操作失败' });
    }
    return;
  }
  if (url.pathname === '/api/evolution/rollback' && req.method === 'POST') {
    try {
      const raw = await readBody(req);
      const body = raw ? JSON.parse(raw) : {};
      json(res, 200, { ok: true, ...(await evolution.rollbackPrompt(body.version ? String(body.version) : undefined)) });
    } catch (error) {
      json(res, 400, { ok: false, error: error instanceof Error ? error.message : '主脑 prompt 回滚失败' });
    }
    return;
  }
  if (url.pathname === '/api/sessions' && req.method === 'GET') {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ sessions: adapter.listSessions() }));
    return;
  }
  if (url.pathname === '/api/sessions' && req.method === 'POST') {
    try {
      const info = await adapter.createSession();
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ ok: true, session: info }));
    } catch (error) {
      res.writeHead(400, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ ok: false, error: error instanceof Error ? error.message : '会话创建失败' }));
    }
    return;
  }
  if (url.pathname === '/api/sessions/activate' && req.method === 'POST') {
    try {
      const body = JSON.parse(await readBody(req));
      const ok = adapter.setActiveSession(String(body.sessionId || ''));
      if (!ok) throw new Error('会话不存在');
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ ok: true, sessionId: adapter.sessionId }));
    } catch (error) {
      res.writeHead(400, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ ok: false, error: error instanceof Error ? error.message : '切换会话失败' }));
    }
    return;
  }
  if (url.pathname.startsWith('/api/sessions/') && req.method === 'DELETE') {
    const sessionId = decodeURIComponent(url.pathname.split('/')[3] || '');
    const ok = adapter.closeSession(sessionId);
    res.writeHead(ok ? 200 : 404, { 'content-type': 'application/json' });
    res.end(JSON.stringify(ok ? { ok: true, sessionId: adapter.sessionId } : { ok: false, error: '会话不存在' }));
    return;
  }
  if (url.pathname === '/api/tasks' && req.method === 'GET') {
    json(res, 200, { tasks: adapter.getTasks() });
    return;
  }
  if (url.pathname === '/api/dag/runs' && req.method === 'GET') {
    json(res, 200, { runs: dagScheduler.listRuns() });
    return;
  }
  if (url.pathname === '/api/dag/runs' && req.method === 'POST') {
    try {
      const body = JSON.parse(await readBody(req));
      if (!Array.isArray(body.tasks) || body.tasks.length === 0) {
        throw new Error('请至少提供一个 DAG 任务');
      }
      const ids = new Set<string>();
      for (const task of body.tasks) {
        if (!task.id || !task.agent || !task.prompt) {
          throw new Error('每个 DAG 任务都需要 id、agent 和 prompt');
        }
        if (ids.has(task.id)) throw new Error(`DAG 任务 id 重复: ${task.id}`);
        ids.add(task.id);
      }
      const run = dagScheduler.submit(String(body.goal || ''), body.tasks);
      json(res, 200, { ok: true, run });
    } catch (error) {
      json(res, 400, { ok: false, error: error instanceof Error ? error.message : 'DAG 提交失败' });
    }
    return;
  }
  if (url.pathname.startsWith('/api/dag/runs/') && req.method === 'GET') {
    const runId = decodeURIComponent(url.pathname.split('/')[4] || '');
    const run = dagScheduler.getRun(runId);
    json(res, run ? 200 : 404, run ? { run } : { ok: false, error: 'DAG 任务不存在' });
    return;
  }
  if (url.pathname.startsWith('/api/dag/runs/') && req.method === 'POST' && url.pathname.endsWith('/stop')) {
    const runId = decodeURIComponent(url.pathname.split('/')[4] || '');
    const ok = dagScheduler.stopRun(runId);
    json(res, ok ? 200 : 404, ok ? { ok: true } : { ok: false, error: 'DAG 任务不存在或已结束' });
    return;
  }
  if (url.pathname.startsWith('/api/tasks/') && req.method === 'POST' && url.pathname.endsWith('/stop')) {
    const taskId = decodeURIComponent(url.pathname.split('/')[3] || '');
    const ok = adapter.stopTask(taskId);
    json(res, ok ? 200 : 404, ok ? { ok: true } : { ok: false, error: '任务不存在' });
    return;
  }
  if (url.pathname === '/api/mcp' && req.method === 'GET') {
    const servers = adapter.getMCPServers ? await adapter.getMCPServers() : [];
    json(res, 200, { servers });
    return;
  }
  if (url.pathname === '/api/mcp' && req.method === 'POST') {
    try {
      if (!adapter.addMCPServer) throw new Error('演示模式不支持 MCP');
      const input = JSON.parse(await readBody(req));
      if (!input.name || !input.transport) throw new Error('请填写 MCP 服务名称和传输类型');
      await adapter.addMCPServer(input);
      json(res, 200, { ok: true });
    } catch (error) {
      json(res, 400, { ok: false, error: error instanceof Error ? error.message : 'MCP 添加失败' });
    }
    return;
  }
  if (url.pathname.startsWith('/api/mcp/') && req.method === 'DELETE') {
    try {
      if (!adapter.removeMCPServer) throw new Error('演示模式不支持 MCP');
      const name = decodeURIComponent(url.pathname.split('/')[3] || '');
      await adapter.removeMCPServer(name);
      json(res, 200, { ok: true });
    } catch (error) {
      json(res, 400, { ok: false, error: error instanceof Error ? error.message : 'MCP 删除失败' });
    }
    return;
  }
  if (url.pathname.startsWith('/api/mcp/') && req.method === 'POST' && url.pathname.endsWith('/tools')) {
    try {
      if (!adapter.updateMCPUseTools) throw new Error('演示模式不支持 MCP');
      const name = decodeURIComponent(url.pathname.split('/')[3] || '');
      const body = JSON.parse(await readBody(req));
      await adapter.updateMCPUseTools(name, Array.isArray(body.toolNames) ? body.toolNames : []);
      json(res, 200, { ok: true });
    } catch (error) {
      json(res, 400, { ok: false, error: error instanceof Error ? error.message : 'MCP 工具更新失败' });
    }
    return;
  }
  if (url.pathname === '/api/agents/config' && req.method === 'GET') {
    const agents = adapter.getAgentConfigs ? await adapter.getAgentConfigs() : [];
    json(res, 200, { agents });
    return;
  }
  if (url.pathname === '/api/agents/config' && req.method === 'POST') {
    try {
      if (!adapter.addAgentConfig) throw new Error('演示模式不支持 Agent 配置');
      const input = JSON.parse(await readBody(req));
      if (!input.name || !input.description || !input.prompt) throw new Error('请填写 Agent 名称、描述和提示词');
      if (input.locate !== 'project' && input.locate !== 'user') throw new Error('locate 仅支持 project 或 user');
      await adapter.addAgentConfig({
        name: String(input.name).trim(),
        description: String(input.description).trim(),
        prompt: String(input.prompt).trim(),
        model: String(input.model || 'quick').trim(),
        tools: input.tools === '*' ? '*' : Array.isArray(input.tools) ? input.tools.map(String) : String(input.tools || '').split(',').map(s => s.trim()).filter(Boolean),
        locate: input.locate,
      });
      json(res, 200, { ok: true });
    } catch (error) {
      json(res, 400, { ok: false, error: error instanceof Error ? error.message : 'Agent 添加失败' });
    }
    return;
  }
  if (url.pathname.startsWith('/api/agents/config/') && req.method === 'DELETE') {
    try {
      if (!adapter.removeAgentConfig) throw new Error('演示模式不支持 Agent 配置');
      const name = decodeURIComponent(url.pathname.split('/')[4] || '');
      await adapter.removeAgentConfig(name);
      json(res, 200, { ok: true });
    } catch (error) {
      json(res, 400, { ok: false, error: error instanceof Error ? error.message : 'Agent 删除失败' });
    }
    return;
  }
  if (url.pathname === '/api/settings/permission' && req.method === 'GET') {
    json(res, 200, { level: adapter.getPermissionLevel?.() ?? 'Ask' });
    return;
  }
  if (url.pathname === '/api/settings/permission' && req.method === 'POST') {
    try {
      if (!adapter.setPermissionLevel) throw new Error('演示模式不支持权限档位');
      const body = JSON.parse(await readBody(req));
      adapter.setPermissionLevel(String(body.level || ''));
      json(res, 200, { ok: true, level: adapter.getPermissionLevel?.() ?? body.level });
    } catch (error) {
      json(res, 400, { ok: false, error: error instanceof Error ? error.message : '权限档位设置失败' });
    }
    return;
  }
  if (url.pathname === '/api/settings') {
    const model = loadModelSettings();
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({
      mode: adapter.mode,
      model: model ? toPublicModelSettings(model) : null,
      applied: adapter.mode === 'core',
    }));
    return;
  }
  if (url.pathname === '/api/settings/model' && req.method === 'POST') {
    try {
      const settings = normalizeModelSettings(JSON.parse(await readBody(req)));
      if (adapter.mode === 'core' && adapter.configureModel) {
        await adapter.configureModel(settings);
      }
      saveModelSettings(settings);
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ ok: true, mode: adapter.mode, applied: adapter.mode === 'core' }));
    } catch (error) {
      res.writeHead(400, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ ok: false, error: error instanceof Error ? error.message : '设置保存失败' }));
    }
    return;
  }
  if (url.pathname === '/api/settings/mode' && req.method === 'POST') {
    try {
      const body = JSON.parse(await readBody(req));
      const nextMode = String(body.mode || '');
      if (nextMode !== 'core' && nextMode !== 'demo') {
        throw new Error('mode 仅支持 core 或 demo');
      }
      if (adapter.mode !== nextMode) {
        const next = nextMode === 'core'
          ? await createCoreAdapter()
          : new DemoAdapter('session-001');
        detachAdapter?.();
        adapter.dispose();
        adapter = next;
        attachAdapter();
      }
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ ok: true, mode: adapter.mode }));
    } catch (error) {
      res.writeHead(400, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ ok: false, error: error instanceof Error ? error.message : '模式切换失败' }));
    }
    return;
  }

  // 生产模式：托管 web/dist
  const staticRoot = path.resolve(__dirname, '../../web/dist');
  const filePath = resolveStatic(staticRoot, url.pathname);
  if (filePath) {
    res.writeHead(200, { 'content-type': contentType(filePath) });
    res.end(fs.readFileSync(filePath));
    return;
  }

  res.writeHead(404, { 'content-type': 'application/json' });
  res.end(JSON.stringify({ error: 'not found' }));
});

const wss = new WebSocketServer({ server, path: '/ws' });

wss.on('connection', ws => {
  clients.add(ws);
  ws.send(JSON.stringify({ type: 'ready', sessionId: adapter.sessionId, agents: adapter.getAgents() }));
  ws.on('message', raw => {
    let event: ClientEvent;
    try {
      event = JSON.parse(String(raw));
    } catch {
      return;
    }
    if (event.type === 'message') {
      void evolution.recordClientEvent('message', { content: event.content }, adapter.sessionId);
      adapter.sendMessage(event.content);
    }
    if (event.type === 'permission') {
      void evolution.recordClientEvent('permission', { requestId: event.requestId, selected: event.selected }, adapter.sessionId);
      adapter.respondPermission(event.requestId, event.selected);
    }
    if (event.type === 'stop') {
      void evolution.recordClientEvent('stop', {}, adapter.sessionId);
      adapter.stop();
    }
    if (event.type === 'ping') ws.send(JSON.stringify({ type: 'pong' }));
  });

  ws.on('close', () => clients.delete(ws));
});

server.listen(PORT, () => {
  console.log(`[jarvis] gateway http://localhost:${PORT}  ws://localhost:${PORT}/ws`);
  console.log(`[jarvis] mode=${adapter.mode === 'core' ? 'sema-core' : 'demo'}`);
});

function resolveStatic(root: string, pathname: string): string | null {
  const rel = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
  const candidate = path.resolve(root, rel);
  if (!candidate.startsWith(root)) return null;
  try {
    return fs.statSync(candidate).isFile() ? candidate : null;
  } catch {
    return null;
  }
}

function contentType(p: string): string {
  if (p.endsWith('.html')) return 'text/html; charset=utf-8';
  if (p.endsWith('.js')) return 'application/javascript';
  if (p.endsWith('.css')) return 'text/css; charset=utf-8';
  if (p.endsWith('.svg')) return 'image/svg+xml';
  if (p.endsWith('.json')) return 'application/json';
  return 'application/octet-stream';
}

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', chunk => {
      raw += chunk;
      if (raw.length > 1_000_000) {
        reject(new Error('请求体过大'));
        req.destroy();
      }
    });
    req.on('end', () => resolve(raw));
    req.on('error', reject);
  });
}

function normalizeModelSettings(input: Partial<ModelSettings>): ModelSettings {
  const existing = loadModelSettings();
  const provider = String(input.provider ?? existing?.provider ?? '').trim();
  const modelName = String(input.modelName ?? existing?.modelName ?? '').trim();
  const baseURL = String(input.baseURL ?? existing?.baseURL ?? '').trim();
  const adapt = String(input.adapt ?? existing?.adapt ?? '').trim();
  const apiKey = String(input.apiKey ?? '').trim() || existing?.apiKey || '';
  if (!provider || !modelName || !baseURL || !adapt || !apiKey) {
    throw new Error('请完整填写服务商、模型名称、Base URL、适配器和 API Key');
  }
  if (adapt !== 'openai' && adapt !== 'anthropic') {
    throw new Error('适配器仅支持 openai 或 anthropic');
  }
  return {
    provider,
    modelName,
    baseURL,
    adapt,
    apiKey,
    maxTokens: Number(input.maxTokens ?? existing?.maxTokens ?? 32000),
    contextLength: Number(input.contextLength ?? existing?.contextLength ?? 128000),
  };
}

function json(res: http.ServerResponse, status: number, data: unknown): void {
  res.writeHead(status, { 'content-type': 'application/json' });
  res.end(JSON.stringify(data));
}
