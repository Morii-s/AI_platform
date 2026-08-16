import fs from 'node:fs';
import { spawn, type ChildProcess } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export interface PoolAgentConfig {
  name: string;
  prompt?: string;
  tools?: string[] | '*';
  model?: string;
}

export interface PoolTaskRequest {
  taskId: string;
  workingDir: string;
  agent: PoolAgentConfig;
  prompt: string;
  timeoutMs?: number;
  permissionLevel?: string;
}

interface RunningEntry {
  child: ChildProcess;
  settled: boolean;
  resolve: (value: string) => void;
  reject: (error: Error) => void;
}

export class AgentPool {
  private running = new Map<string, RunningEntry>();

  constructor(private readonly concurrency = 4) {}

  runTask(req: PoolTaskRequest): Promise<string> {
    if (this.running.has(req.taskId)) {
      return Promise.reject(new Error(`任务已存在: ${req.taskId}`));
    }
    if (this.running.size >= this.concurrency) {
      return Promise.reject(new Error('AgentPool 并发已满'));
    }

    return new Promise<string>((resolve, reject) => {
      const jsPath = path.resolve(__dirname, 'poolWorker.js');
      const tsPath = path.resolve(__dirname, 'poolWorker.ts');
      const workerPath = fs.existsSync(jsPath) ? jsPath : tsPath;
      const args = workerPath.endsWith('.ts')
        ? ['--import', 'tsx', workerPath]
        : [workerPath];

      const child = spawn(process.execPath, args, {
        env: {
          ...process.env,
          POOL_TASK_ID: req.taskId,
          POOL_WORKING_DIR: req.workingDir,
          POOL_AGENT_JSON: JSON.stringify(req.agent),
          POOL_PROMPT: req.prompt,
          POOL_TIMEOUT_MS: String(req.timeoutMs || 600_000),
          POOL_PERMISSION_LEVEL: req.permissionLevel || 'Ask',
        },
        stdio: ['ignore', 'pipe', 'pipe'],
      });

      let output = '';
      child.stdout.on('data', chunk => {
        output += chunk;
      });
      child.stderr.on('data', chunk => {
        process.stderr.write(`[pool:${req.taskId}] ${chunk}`);
      });

      const entry: RunningEntry = { child, settled: false, resolve, reject };
      this.running.set(req.taskId, entry);

      child.on('error', error => {
        if (entry.settled) return;
        entry.settled = true;
        this.running.delete(req.taskId);
        reject(error);
      });

      child.on('exit', code => {
        if (entry.settled) return;
        entry.settled = true;
        this.running.delete(req.taskId);
        if (code === 0) {
          try {
            const start = output.lastIndexOf('{"taskId":');
            const data = start >= 0 ? JSON.parse(output.slice(start).trim()) : {};
            resolve(String(data.result || ''));
          } catch {
            reject(new Error('Agent 工作进程输出解析失败'));
          }
        } else {
          reject(new Error(`Agent 工作进程异常退出: ${code}`));
        }
      });
    });
  }

  stopTask(taskId: string): boolean {
    const entry = this.running.get(taskId);
    if (!entry || entry.settled) return false;
    entry.settled = true;
    this.running.delete(taskId);
    entry.child.kill();
    entry.resolve('');
    return true;
  }

  activeCount(): number {
    return this.running.size;
  }

  dispose(): void {
    for (const entry of this.running.values()) {
      entry.settled = true;
      entry.child.kill();
      entry.resolve('');
    }
    this.running.clear();
  }
}
