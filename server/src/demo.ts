import { randomUUID } from 'node:crypto';
import { AgentSnapshot, ServerEvent, SessionAdapter, SessionInfo, TaskInfo } from './types.js';

const BUSINESS_AGENTS = [
  { id: 'dev-agent', label: '研发 Agent', blurb: '代码检索、重构、编写' },
  { id: 'data-agent', label: '数据 Agent', blurb: '查询、分析、报表' },
  { id: 'wiki-agent', label: '知识 Agent', blurb: '检索、问答、沉淀' },
] as const;

interface DemoSessionState {
  sessionId: string;
  createdAt: number;
  timers: ReturnType<typeof setTimeout>[];
  agents: AgentSnapshot[];
  stopped: boolean;
}

function now() {
  return Date.now();
}

function pickBusiness(prompt: string) {
  if (/数据|报表|分析|sql|统计/i.test(prompt)) return 'data-agent';
  if (/文档|知识|wiki|搜索|资料/i.test(prompt)) return 'wiki-agent';
  return 'dev-agent';
}

function createAgents(): AgentSnapshot[] {
  return [
    { id: 'main-brain', name: 'main-brain', label: '主脑 Agent', role: 'brain', status: 'idle' },
    ...BUSINESS_AGENTS.map(a => ({
      id: a.id,
      name: a.id,
      label: a.label,
      role: 'business' as const,
      status: 'idle' as const,
    })),
  ];
}

function createSessionState(sessionId: string): DemoSessionState {
  return {
    sessionId,
    createdAt: now(),
    timers: [],
    agents: createAgents(),
    stopped: false,
  };
}

export class DemoAdapter implements SessionAdapter {
  readonly mode = 'demo' as const;
  private sends = new Set<(event: ServerEvent) => void>();
  private sessions = new Map<string, DemoSessionState>();
  private activeSessionId = '';

  constructor(sessionId: string) {
    void this.createSession(sessionId);
  }

  get sessionId(): string {
    return this.activeSessionId;
  }

  attach(send: (event: ServerEvent) => void): () => void {
    this.sends.add(send);
    this.emitReady();
    return () => this.sends.delete(send);
  }

  createSession(sessionId?: string): Promise<SessionInfo> {
    const id = sessionId || randomUUID();
    if (!this.sessions.has(id)) {
      this.sessions.set(id, createSessionState(id));
    }
    this.setActiveSession(id);
    return Promise.resolve(this.toInfo(id));
  }

  setActiveSession(sessionId: string): boolean {
    if (!this.sessions.has(sessionId)) return false;
    this.activeSessionId = sessionId;
    this.emitReady();
    return true;
  }

  closeSession(sessionId: string): boolean {
    const state = this.sessions.get(sessionId);
    if (!state) return false;
    state.timers.forEach(clearTimeout);
    this.sessions.delete(sessionId);
    if (this.activeSessionId === sessionId) {
      const next = this.sessions.keys().next().value;
      if (next) this.setActiveSession(next);
      else this.activeSessionId = '';
    }
    return true;
  }

  listSessions(): SessionInfo[] {
    return [...this.sessions.keys()].map(id => this.toInfo(id));
  }

  getTasks(): TaskInfo[] {
    return [];
  }

  stopTask(taskId: string): boolean {
    return false;
  }

  getAgents(): AgentSnapshot[] {
    const state = this.current();
    return state ? state.agents.map(a => ({ ...a })) : [];
  }

  sendMessage(content: string): void {
    const state = this.current();
    if (!state || this.sends.size === 0) return;
    state.stopped = false;
    this.emit({ type: 'state', state: 'processing' });
    const target = pickBusiness(content);
    const targetAgent = BUSINESS_AGENTS.find(a => a.id === target) ?? BUSINESS_AGENTS[0];
    const targets = target === 'dev-agent' ? ['dev-agent', 'data-agent'] : [target];

    this.setAgent(state, 'main-brain', 'working', '正在拆解任务并选择执行 Agent');

    const mainId = `msg-${now()}-main`;
    this.emit({ type: 'message:start', messageId: mainId, agentId: 'main-brain', agentName: '主脑 Agent' });
    const mainLines = [
      '我先把这个需求拆成可执行的任务。',
      '根据你的描述，我会调度对应业务 Agent 完成，再汇总结果给你。',
      '',
    ];
    this.stream(state, mainId, mainLines, 160, 340);

    this.after(state, 900, () => {
      this.activity(state, 'brain-plan', 'brain', '主脑 Agent 完成意图识别，开始调度');
      this.activity(state, 'dispatch', 'dispatch', `派发任务给 ${targetAgent.label}`);

      let offset = 0;
      targets.forEach((agentId, index) => {
        this.after(state, 1400 + offset, () => {
          const agent = BUSINESS_AGENTS.find(a => a.id === agentId)!;
          const title = agentId === 'dev-agent' ? '分析项目结构与关键实现' : agentId === 'data-agent' ? '汇总数据口径与指标' : '检索相关资料并整理';
          this.setAgent(state, agentId, 'working', title);
          this.activity(state, 'agent-start', 'agent', `${agent.label} 开始执行：${title}`, agentId, agent.label);

          if (agentId === 'dev-agent') {
            this.after(state, 600, () => this.activity(state, 'tool', 'tool', 'search_files 扫描项目结构', agentId, agent.label));
            this.after(state, 1500, () => this.activity(state, 'tool', 'tool', 'view_file 读取核心模块', agentId, agent.label));
            this.after(state, 2400, () => {
              this.requestPermission(state, agentId, agent.label);
            });
          } else {
            this.after(state, 600, () => this.activity(state, 'tool', 'tool', 'query 执行数据查询', agentId, agent.label));
            this.after(state, 1500, () => this.activity(state, 'tool', 'tool', 'chart 生成分析图表', agentId, agent.label));
          }

          this.after(state, 3400, () => {
            const result = agentId === 'dev-agent'
              ? '已完成代码调研：定位到 3 个关键模块，给出 2 处可优化点。'
              : agentId === 'data-agent'
                ? '已汇总 12 个指标，生成趋势对比。'
                : '已整理 8 篇相关资料，形成知识索引。';
            this.setAgent(state, agentId, 'done', undefined, result);
            this.activity(state, 'agent-end', 'agent', `${agent.label} 执行完成`, agentId, agent.label);
          });
        });
        offset += 900;
      });

      this.after(state, 4600 + (targets.length - 1) * 900, () => {
        this.setAgent(state, 'main-brain', 'working', '正在汇总各 Agent 结果');
        const finalId = `msg-${now()}-final`;
        this.emit({ type: 'message:start', messageId: finalId, agentId: 'main-brain', agentName: '主脑 Agent' });
        const lines = [
          '任务已经由各业务 Agent 执行完成，下面是汇总：',
          '',
          `1. ${targets.map(id => BUSINESS_AGENTS.find(a => a.id === id)?.label ?? id).join('、')} 已完成本次拆解。`,
          '2. 执行过程中的关键信息已进入会话上下文，后续可以直接追问细节。',
          '3. 如果你需要调整范围或让某个 Agent 深入处理，直接告诉我即可。',
          '',
          '需要我把结果落成一份文档吗？',
        ];
        this.stream(state, finalId, lines, 90, 220, () => {
          this.setAgent(state, 'main-brain', 'idle');
          this.emit({ type: 'state', state: 'idle' });
        });
      });
    });
  }

  respondPermission(requestId: string, selected: string): void {
    const state = this.current();
    if (!state) return;
    const decision = selected === 'refuse' ? '拒绝' : selected === 'agree' ? '允许一次' : '允许';
    this.activity(state, 'permission', 'permission', `用户${decision}工具执行`, 'dev-agent', '研发 Agent');
  }

  stop(): void {
    const state = this.current();
    if (!state) return;
    state.stopped = true;
    state.timers.forEach(clearTimeout);
    state.timers = [];
    this.setAgent(state, 'main-brain', 'idle', '已中断');
    this.emit({ type: 'state', state: 'idle' });
  }

  dispose(): void {
    this.sessions.forEach(state => state.timers.forEach(clearTimeout));
    this.sessions.clear();
    this.activeSessionId = '';
  }

  private current(): DemoSessionState | undefined {
    return this.sessions.get(this.activeSessionId);
  }

  private toInfo(sessionId: string): SessionInfo {
    const state = this.sessions.get(sessionId);
    return {
      sessionId,
      createdAt: state?.createdAt ?? now(),
      active: sessionId === this.activeSessionId,
    };
  }

  private emitReady(): void {
    const state = this.current();
    if (!state) return;
    this.emit({ type: 'ready', sessionId: state.sessionId, agents: state.agents });
  }

  private stream(
    state: DemoSessionState,
    messageId: string,
    lines: string[],
    charDelay: number,
    lineDelay: number,
    done?: () => void,
  ): void {
    let cursor = 0;
    let lineIndex = 0;
    const tick = () => {
      if (state.stopped) return;
      const line = lines[lineIndex] ?? '';
      if (cursor < line.length) {
        const delta = line.slice(cursor, cursor + 2);
        cursor += 2;
        this.emit({ type: 'message:chunk', messageId, delta });
        this.after(state, charDelay, tick);
      } else if (lineIndex < lines.length - 1) {
        this.emit({ type: 'message:chunk', messageId, delta: '\n' });
        lineIndex += 1;
        cursor = 0;
        this.after(state, lineDelay, tick);
      } else {
        const full = lines.join('\n');
        this.emit({ type: 'message:complete', messageId, content: full, agentId: 'main-brain', agentName: '主脑 Agent' });
        done?.();
      }
    };
    this.after(state, 400, tick);
  }

  private requestPermission(state: DemoSessionState, agentId: string, agentName: string): void {
    this.emit({
      type: 'permission:request',
      requestId: `perm-${now()}`,
      toolName: 'write_file',
      title: '研发 Agent 请求写文件',
      content: '将在项目根目录生成 analysis.md，记录本次代码调研结论。',
      options: { agree: '允许一次', allow: '允许本次会话', refuse: '拒绝' },
    });
    this.activity(state, 'permission', 'permission', '等待用户审批 write_file', agentId, agentName);
  }

  private setAgent(state: DemoSessionState, id: string, status: AgentSnapshot['status'], title?: string, result?: string): void {
    state.agents = state.agents.map(a => {
      if (a.id !== id) return a;
      const next: AgentSnapshot = { ...a, status, title, result };
      if (status === 'working' && !a.startedAt) next.startedAt = now();
      if (status === 'done' || status === 'error') next.finishedAt = now();
      return next;
    });
    const agent = state.agents.find(a => a.id === id);
    if (agent) this.emit({ type: 'agent:update', agent });
  }

  private activity(
    state: DemoSessionState,
    id: string,
    kind: string,
    text: string,
    agentId?: string,
    agentName?: string,
  ): void {
    this.emit({ type: 'activity', id: `${id}-${now()}-${Math.random().toString(36).slice(2, 6)}`, kind, text, agentId, agentName, at: now() });
  }

  private after(state: DemoSessionState, ms: number, fn: () => void): void {
    state.timers.push(setTimeout(fn, ms));
  }

  private emit(event: ServerEvent): void {
    this.sends.forEach(send => send(event));
  }
}
