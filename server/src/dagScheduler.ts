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
    private readonly getPermissionLevel: () => string = () => 'Ask',
    private readonly concurrency = 3,
  ) {
    this.timer = setInterval(() => this.tick(), 300);
  }

  submit(goal: string, tasks: DagTaskInput[]): DagRun {
    this.validateTasks(tasks);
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
      if (task.status === 'registered') {
        task.status = 'stopped';
        task.finishedAt = Date.now();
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
        permissionLevel: this.getPermissionLevel(),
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

  private validateTasks(tasks: DagTaskInput[]): void {
    const ids = new Set<string>();
    for (const task of tasks) {
      if (!task.id || !task.agent || !task.prompt) throw new Error('每个 DAG 任务都需要 id、agent 和 prompt');
      if (ids.has(task.id)) throw new Error(`DAG 任务 id 重复: ${task.id}`);
      ids.add(task.id);
    }
    for (const task of tasks) {
      for (const dependency of task.dependsOn || []) {
        if (dependency === task.id) throw new Error(`DAG 任务不能依赖自身: ${task.id}`);
        if (!ids.has(dependency)) throw new Error(`DAG 任务 ${task.id} 依赖不存在的任务: ${dependency}`);
      }
    }
    const visiting = new Set<string>();
    const visited = new Set<string>();
    const byId = new Map(tasks.map(task => [task.id, task]));
    const visit = (id: string): void => {
      if (visiting.has(id)) throw new Error(`DAG 存在循环依赖: ${id}`);
      if (visited.has(id)) return;
      visiting.add(id);
      for (const dependency of byId.get(id)?.dependsOn || []) visit(dependency);
      visiting.delete(id);
      visited.add(id);
    };
    tasks.forEach(task => visit(task.id));
  }
}
