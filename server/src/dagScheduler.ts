import { AgentPool } from './agentPool.js';

export interface DagTaskInput {
  id: string;
  agent: string;
  prompt: string;
  workingDir?: string;
  dependsOn?: string[];
}

export interface DagTaskState extends DagTaskInput {
  dependsOn: string[];
  status: 'registered' | 'running' | 'done' | 'error' | 'stopped';
  result?: string;
  error?: string;
  startedAt?: number;
  finishedAt?: number;
}

export interface DagRun {
  id: string;
  goal: string;
  status: 'running' | 'done' | 'error' | 'stopped';
  createdAt: number;
  completedAt?: number;
  tasks: DagTaskState[];
}

const DEFAULT_AGENT_PROMPTS: Record<string, string> = {
  'dev-agent': '你是研发 Agent。专注代码检索、模块分析、重构和工程实现。只做被分配的任务，完成后给出简洁报告。',
  'data-agent': '你是数据 Agent。负责查询、分析数据并产出结构化结论。',
  'wiki-agent': '你是知识 Agent。负责检索资料、回答问题并把结论沉淀到知识库。',
};

const TERMINAL: DagTaskState['status'][] = ['done', 'error', 'stopped'];

export class DagScheduler {
  private runs = new Map<string, DagRun>();
  private timer: ReturnType<typeof setInterval>;

  constructor(
    private readonly pool: AgentPool,
    private readonly defaultWorkingDir: string,
    private readonly concurrency = 3,
  ) {
    this.timer = setInterval(() => this.tick(), 300);
  }

  submit(goal: string, tasks: DagTaskInput[]): DagRun {
    const id = `dag-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const run: DagRun = {
      id,
      goal: goal || 'DAG 任务',
      status: 'running',
      createdAt: Date.now(),
      tasks: tasks.map(task => ({
        ...task,
        dependsOn: task.dependsOn || [],
        status: 'registered',
      })),
    };
    this.runs.set(id, run);
    this.tick();
    return run;
  }

  getRun(id: string): DagRun | undefined {
    return this.runs.get(id);
  }

  listRuns(): DagRun[] {
    return [...this.runs.values()];
  }

  stopRun(id: string): boolean {
    const run = this.runs.get(id);
    if (!run || run.status !== 'running') return false;
    run.status = 'stopped';
    run.completedAt = Date.now();
    for (const task of run.tasks) {
      if (task.status === 'running') {
        this.pool.stopTask(`${run.id}:${task.id}`);
        task.status = 'stopped';
      }
    }
    return true;
  }

  dispose(): void {
    clearInterval(this.timer);
    for (const run of this.runs.values()) {
      if (run.status === 'running') this.stopRun(run.id);
    }
  }

  private tick(): void {
    for (const run of this.runs.values()) {
      if (run.status !== 'running') continue;
      let active = run.tasks.filter(t => t.status === 'running').length;
      for (const task of run.tasks) {
        if (task.status !== 'registered') continue;
        const depFailed = task.dependsOn.some(dep => {
          const depTask = run.tasks.find(t => t.id === dep);
          return depTask?.status === 'error' || depTask?.status === 'stopped';
        });
        if (depFailed) {
          task.status = 'error';
          task.error = '依赖任务未成功完成';
          task.finishedAt = Date.now();
          this.finishIfComplete(run);
          continue;
        }
        const ready = task.dependsOn.every(dep => {
          const depTask = run.tasks.find(t => t.id === dep);
          return depTask?.status === 'done';
        });
        if (!ready || active >= this.concurrency) continue;
        active += 1;
        void this.startTask(run, task);
      }
    }
  }

  private async startTask(run: DagRun, task: DagTaskState): Promise<void> {
    task.status = 'running';
    task.startedAt = Date.now();
    const dependencyContext = run.tasks
      .filter(t => task.dependsOn.includes(t.id) && t.status === 'done' && t.result)
      .map(t => `任务 ${t.id} 结果：${t.result}`)
      .join('\n');
    const prompt = dependencyContext
      ? `${task.prompt}\n\n[依赖任务结果]\n${dependencyContext}`
      : task.prompt;
    try {
      const result = await this.pool.runTask({
        taskId: `${run.id}:${task.id}`,
        workingDir: task.workingDir || this.defaultWorkingDir,
        agent: {
          name: task.agent,
          prompt: DEFAULT_AGENT_PROMPTS[task.agent] || '你是业务 Agent。完成被分配的任务并给出简洁报告。',
        },
        prompt,
      });
      task.status = 'done';
      task.result = result;
    } catch (error) {
      task.status = 'error';
      task.error = error instanceof Error ? error.message : String(error);
    } finally {
      task.finishedAt = Date.now();
      this.finishIfComplete(run);
    }
  }

  private finishIfComplete(run: DagRun): void {
    if (run.status !== 'running') return;
    if (!run.tasks.every(task => TERMINAL.includes(task.status))) return;
    run.status = run.tasks.some(task => task.status === 'error') ? 'error' : 'done';
    run.completedAt = Date.now();
  }
}
