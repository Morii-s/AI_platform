import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { MAIN_AGENT_ID } from 'sema-core/types';
import { AgentConfigInput, AgentSnapshot, MCPServerInput, ServerEvent, SessionAdapter, SessionInfo, TaskInfo } from './types.js';
import { loadModelSettings, ModelSettings, toModelId } from './modelSettings.js';

/**
 * sema-core 真机适配器。
 * 仅在 SEMA_USE_CORE=1 且模型配置就绪时启用，否则回退到 DemoAdapter。
 * 主脑 Agent 与业务 Agent 全部通过 AgentConfig 注册，调度走原生 sub_agent 工具。
 */
export class CoreAdapter implements SessionAdapter {
  readonly mode = 'core' as const;
  private sends = new Set<(event: ServerEvent) => void>();
  private core: any = null;
  private sessions = new Map<string, any>();
  private sessionInfos = new Map<string, { sessionId: string; createdAt: number }>();
  private activeSessionId = '';
  private activeSession: any = null;
  private listeners: Array<{ session: any; event: string; fn: (data: any) => void }> = [];
  private taskAgents = new Map<string, { agentType: string; agentName: string }>();
  private activeTasks: Array<{ taskId: string; agentType: string; agentName: string }> = [];
  private messageOwners = new Map<string, { agentType: string; agentName: string }>();
  private agents: AgentSnapshot[] = createAgents();
  private permissionLevel = 'Ask';

  get sessionId(): string {
    return this.activeSessionId;
  }

  static async create(sessionId: string, workingDir: string): Promise<CoreAdapter> {
    const adapter = new CoreAdapter();
    const mod = await import('sema-core');
    const SemaCore = mod.SemaCore;
    const core = new SemaCore({
      workingDir: path.resolve(workingDir),
      systemPrompt:
        '你是 Sema AI 中台的主脑 Agent。你的职责是理解用户意图、拆解任务，并通过 sub_agent 工具把任务派发给合适的业务 Agent：dev-agent（研发）、data-agent（数据分析）、wiki-agent（知识库）。不要亲自执行本应由业务 Agent 完成的调研、分析或写代码任务；业务 Agent 返回结果后，你负责汇总并以简洁、结构化的方式回答用户。对于预计耗时较长的任务，应使用 background: true 启动后台任务，并告知用户任务已启动。',
      systemPromptMode: 'append',
    });
    adapter.core = core;
    await adapter.configureModels(core);

    await core.addAgentConf({
      name: 'dev-agent',
      description: '负责代码检索、重构与工程实现',
      model: 'main',
      tools: '*',
      locate: 'project',
      prompt: '你是研发 Agent。专注代码检索、模块分析、重构和工程实现。只做被分配的任务，完成后给出简洁报告。',
    });
    await core.addAgentConf({
      name: 'data-agent',
      description: '负责数据查询、分析与报表',
      model: 'quick',
      tools: ['search_files', 'view_file', 'run_shell'],
      locate: 'project',
      prompt: '你是数据 Agent。负责查询、分析数据并产出结构化结论。',
    });
    await core.addAgentConf({
      name: 'wiki-agent',
      description: '负责资料检索、问答与知识沉淀',
      model: 'quick',
      tools: ['search_files', 'view_file', 'search_content'],
      locate: 'project',
      prompt: '你是知识 Agent。负责检索资料、回答问题并把结论沉淀到知识库。',
    });

    await adapter.createSession(sessionId);
    return adapter;
  }

  private async configureModels(core: any): Promise<void> {
    const env = process.env;
    const settings: ModelSettings | null = env.SEMA_MODEL_NAME
      ? {
          provider: env.SEMA_MODEL_PROVIDER || 'custom',
          modelName: env.SEMA_MODEL_NAME,
          baseURL: env.SEMA_MODEL_BASE_URL || '',
          apiKey: env.SEMA_MODEL_API_KEY || '',
          adapt: env.SEMA_MODEL_ADAPT || 'openai',
          maxTokens: Number(env.SEMA_MODEL_MAX_TOKENS || 32000),
          contextLength: Number(env.SEMA_MODEL_CONTEXT_LENGTH || 128000),
        }
      : loadModelSettings();

    if (settings) {
      await this.applyModelConfig(settings);
      return;
    }

    const modelData = await core.getModelData();
    if (!modelData?.taskConfig?.main) {
      throw new Error('未配置模型：请设置 SEMA_MODEL_NAME / SEMA_MODEL_PROVIDER / SEMA_MODEL_BASE_URL / SEMA_MODEL_API_KEY，或先配置 ~/.sema/model.conf');
    }
  }

  async configureModel(settings: ModelSettings): Promise<void> {
    if (!this.core) throw new Error('sema-core 未初始化');
    await this.applyModelConfig(settings);
  }

  private async applyModelConfig(settings: ModelSettings): Promise<void> {
    const modelId = toModelId(settings);
    await this.core.addModel({
      provider: settings.provider,
      modelName: settings.modelName,
      baseURL: settings.baseURL,
      apiKey: settings.apiKey,
      maxTokens: settings.maxTokens,
      contextLength: settings.contextLength,
      adapt: settings.adapt,
    }, true);
    await this.core.applyTaskModel({ main: modelId, quick: modelId });
  }

  attach(send: (event: ServerEvent) => void): () => void {
    this.sends.add(send);
    this.emitReady();
    return () => this.sends.delete(send);
  }

  createSession(sessionId?: string): Promise<SessionInfo> {
    const id = sessionId || randomUUID();
    if (this.sessions.has(id)) {
      this.setActiveSession(id);
      return Promise.resolve(this.toInfo(id));
    }
    return this.core.createSession({ sessionId: id }).then((result: any) => {
      if (!result.ok) {
        throw new Error(result.error);
      }
      this.sessions.set(id, result.session);
      this.sessionInfos.set(id, { sessionId: id, createdAt: Date.now() });
      this.bindSessionEvents(result.session);
      this.setActiveSession(id);
      return this.toInfo(id);
    });
  }

  setActiveSession(sessionId: string): boolean {
    const session = this.sessions.get(sessionId);
    if (!session) return false;
    this.activeSessionId = sessionId;
    this.activeSession = session;
    this.agents = createAgents();
    this.taskAgents.clear();
    this.activeTasks = [];
    this.messageOwners.clear();
    this.emitReady();
    return true;
  }

  closeSession(sessionId: string): boolean {
    const session = this.sessions.get(sessionId);
    if (!session) return false;
    this.removeSessionListeners(session);
    session.dispose();
    this.sessions.delete(sessionId);
    this.sessionInfos.delete(sessionId);
    if (this.activeSessionId === sessionId) {
      const next = this.sessions.keys().next().value;
      if (next) this.setActiveSession(next);
      else {
        this.activeSessionId = '';
        this.activeSession = null;
        this.agents = createAgents();
      }
    }
    return true;
  }

  listSessions(): SessionInfo[] {
    return [...this.sessionInfos.keys()].map(id => this.toInfo(id));
  }

  getTasks(): TaskInfo[] {
    if (!this.activeSession) return [];
    const list = this.activeSession.getTaskList?.() ?? [];
    return list.map((task: any) => ({
      taskId: task.taskId,
      type: task.type,
      command: task.command,
      status: task.status,
      agentType: task.agentType,
      foreground: task.foreground,
      startTime: task.startTime,
      endTime: task.endTime,
    }));
  }

  stopTask(taskId: string): boolean {
    return this.activeSession?.stopTask?.(taskId) ?? false;
  }

  getPermissionLevel(): string {
    return this.permissionLevel;
  }

  setPermissionLevel(level: string): void {
    if (!['Ask', 'AutoEdit', 'AutoRun', 'Bypass'].includes(level)) {
      throw new Error('权限档位仅支持 Ask / AutoEdit / AutoRun / Bypass');
    }
    this.permissionLevel = level;
    this.activeSession?.updatePermissionLevel?.(level);
  }

  async getMCPServers(): Promise<any[]> {
    return this.core ? await this.core.getMCPServerInfo() : [];
  }

  async addMCPServer(config: MCPServerInput): Promise<void> {
    if (!this.core) throw new Error('sema-core 未初始化');
    await this.core.addMCPServer({
      ...config,
      scope: config.scope || 'project',
    });
  }

  async removeMCPServer(name: string): Promise<void> {
    await this.core?.removeMCPServer(name);
  }

  async updateMCPUseTools(name: string, toolNames: string[]): Promise<void> {
    await this.core?.updateMCPUseTools(name, toolNames);
  }

  async getAgentConfigs(): Promise<any[]> {
    return this.core ? await this.core.getAgentsInfo() : [];
  }

  async addAgentConfig(config: AgentConfigInput): Promise<void> {
    if (!this.core) throw new Error('sema-core 未初始化');
    await this.core.addAgentConf(config);
  }

  async removeAgentConfig(name: string): Promise<void> {
    await this.core?.removeAgentConf(name);
  }

  getAgents(): AgentSnapshot[] {
    return this.agents.map(a => ({ ...a }));
  }

  sendMessage(content: string): void {
    this.activeSession?.processUserInput(content);
  }

  respondPermission(requestId: string, selected: string): void {
    this.activeSession?.respondToToolPermission({
      toolId: requestId,
      toolName: 'write_file',
      selected,
    });
  }

  stop(): void {
    this.activeSession?.interrupt();
  }

  dispose(): void {
    this.listeners.forEach(({ session, event, fn }) => session?.off(event, fn));
    this.listeners = [];
    this.sessions.forEach(session => session?.dispose());
    this.sessions.clear();
    this.sessionInfos.clear();
    this.core?.dispose();
  }

  private bindSessionEvents(session: any): void {
    const on = (event: string, fn: (data: any) => void) => {
      const wrapped = (data: any) => {
        if (session !== this.activeSession) return;
        fn(data);
      };
      session.on(event, wrapped);
      this.listeners.push({ session, event, fn: wrapped });
    };

    on('message:text:chunk', (data: { id: string; delta: string }) => {
      const owner = this.messageOwners.get(data.id)
        ?? this.activeTasks[this.activeTasks.length - 1]
        ?? { agentType: 'main-brain', agentName: '主脑 Agent' };
      this.messageOwners.set(data.id, owner);
      this.emit({ type: 'message:chunk', messageId: data.id, delta: data.delta, agentId: owner.agentType, agentName: owner.agentName });
    });

    on('message:complete', (data: { id: string; agentId: string; content: string }) => {
      this.messageOwners.delete(data.id);
      const task = this.taskAgents.get(data.agentId);
      const isMain = data.agentId === MAIN_AGENT_ID;
      this.emit({
        type: 'message:complete',
        messageId: data.id,
        content: data.content,
        agentId: task?.agentType ?? (isMain ? 'main-brain' : data.agentId),
        agentName: task?.agentName ?? (isMain ? '主脑 Agent' : '业务 Agent'),
      });
    });

    on('state:update', (data: { state: string }) => {
      const processing = data.state !== 'idle';
      this.setAgent('main-brain', processing ? 'working' : 'idle', processing ? '正在处理用户请求' : undefined);
      this.emit({ type: 'state', state: processing ? 'processing' : 'idle' });
    });

    on('task:agent:start', (data: { taskId: string; agent_type: string; title: string; instructions: string }) => {
      const agent = this.agents.find(a => a.id === data.agent_type);
      const identity = { agentType: data.agent_type, agentName: agent?.label ?? '业务 Agent' };
      this.taskAgents.set(data.taskId, identity);
      this.activeTasks.push({ taskId: data.taskId, ...identity });
      this.setAgent(data.agent_type, 'working', data.title, undefined);
      this.activity('agent-start', 'agent', `${data.agent_type} 开始执行：${data.title}`, data.agent_type, agent?.label);
    });

    on('task:agent:end', (data: { taskId: string; status: string; content: string }) => {
      const task = this.taskAgents.get(data.taskId);
      this.taskAgents.delete(data.taskId);
      const activeIndex = this.activeTasks.findIndex(t => t.taskId === data.taskId);
      if (activeIndex >= 0) this.activeTasks.splice(activeIndex, 1);
      const agentId = task?.agentType ?? 'dev-agent';
      const agentName = task?.agentName ?? '业务 Agent';
      this.setAgent(agentId, data.status === 'failed' ? 'error' : 'done', undefined, data.content);
      this.activity('agent-end', 'agent', `${agentId} 执行完成`, agentId, agentName);
    });

    on('session:interrupted', () => {
      this.activeTasks = [];
      this.messageOwners.clear();
      this.agents.forEach(agent => {
        if (agent.status !== 'working') return;
        if (agent.role === 'brain') {
          this.setAgent(agent.id, 'idle', '已中断');
        } else {
          this.setAgent(agent.id, 'done', undefined, '已中断');
        }
      });
      this.emit({ type: 'state', state: 'idle' });
    });

    on('tool:permission:request', (data: { agentId: string; toolId: string; toolName: string; title: string; content: string; options: Record<string, string> }) => {
      this.emit({
        type: 'permission:request',
        requestId: data.toolId,
        toolName: data.toolName,
        title: data.title,
        content: typeof data.content === 'string' ? data.content : JSON.stringify(data.content),
        options: data.options,
      });
    });

    on('tool:execution:complete', (data: { agentId: string; toolName: string; title: string; summary: string }) => {
      const isMain = data.agentId === MAIN_AGENT_ID;
      const task = this.taskAgents.get(data.agentId);
      const agentId = isMain ? 'main-brain' : task?.agentType ?? data.agentId;
      const agentName = isMain ? '主脑 Agent' : task?.agentName;
      this.activity('tool', 'tool', `${data.toolName} ${data.summary ? `· ${data.summary}` : ''}`, agentId, agentName);
    });
  }

  private removeSessionListeners(session: any): void {
    this.listeners = this.listeners.filter(entry => {
      if (entry.session !== session) return true;
      entry.session?.off(entry.event, entry.fn);
      return false;
    });
  }

  private toInfo(sessionId: string): SessionInfo {
    const info = this.sessionInfos.get(sessionId);
    return {
      sessionId,
      createdAt: info?.createdAt ?? Date.now(),
      active: sessionId === this.activeSessionId,
    };
  }

  private emitReady(): void {
    const state = this.sessions.get(this.activeSessionId);
    if (!state) return;
    this.emit({ type: 'ready', sessionId: this.activeSessionId, agents: this.agents });
  }

  private setAgent(id: string, status: AgentSnapshot['status'], title?: string, result?: string): void {
    this.agents = this.agents.map(a => {
      if (a.id !== id) return a;
      const next: AgentSnapshot = { ...a, status, title, result };
      if (status === 'working' && !a.startedAt) next.startedAt = Date.now();
      if (status === 'done' || status === 'error') next.finishedAt = Date.now();
      return next;
    });
    const agent = this.agents.find(a => a.id === id);
    if (agent) this.emit({ type: 'agent:update', agent });
  }

  private activity(id: string, kind: string, text: string, agentId?: string, agentName?: string): void {
    this.emit({
      type: 'activity',
      id: `${id}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      kind,
      text,
      agentId,
      agentName,
      at: Date.now(),
    });
  }

  private emit(event: ServerEvent): void {
    this.sends.forEach(send => send(event));
  }
}

function createAgents(): AgentSnapshot[] {
  return [
    { id: 'main-brain', name: 'main-brain', label: '主脑 Agent', role: 'brain', status: 'idle' },
    { id: 'dev-agent', name: 'dev-agent', label: '研发 Agent', role: 'business', status: 'idle' },
    { id: 'data-agent', name: 'data-agent', label: '数据 Agent', role: 'business', status: 'idle' },
    { id: 'wiki-agent', name: 'wiki-agent', label: '知识 Agent', role: 'business', status: 'idle' },
  ];
}
