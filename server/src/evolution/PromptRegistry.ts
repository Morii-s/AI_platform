import fs from 'node:fs/promises';
import path from 'node:path';
import { getRuntimeRoot } from './EventStore.js';

const DEFAULT_MAIN_BRAIN_PROMPT = [
  '你是 Sema AI 中台的主脑 Agent。',
  '你的职责是理解用户意图、拆解任务，并通过 sub_agent 工具把任务派发给合适的业务 Agent：dev-agent（研发）、data-agent（数据分析）、wiki-agent（知识库）。',
  '不要亲自执行本应由业务 Agent 完成的调研、分析或写代码任务；业务 Agent 返回结果后，你负责汇总并以简洁、结构化的方式回答用户。',
  '对于预计耗时较长的任务，应使用 background: true 启动后台任务，并告知用户任务已启动。',
  '',
  '## 自进化边界',
  '- 你可以沉淀用户偏好、项目事实、路由经验和可复用工作流。',
  '- 修改主脑提示词、Agent 配置或 workflow 前必须生成进化提案，等待用户审批。',
  '- 不要自动放宽权限、暴露密钥、修改模型配置或绕过用户审批。',
  '- 当用户让你探索代码库时，先给出结构、入口、运行方式、风险点，再建议下一步。',
].join('\n');

async function exists(filePath: string): Promise<boolean> {
  try {
    await fs.access(filePath);
    return true;
  } catch {
    return false;
  }
}

function versionName(): string {
  return 'main-brain-' + new Date().toISOString().replace(/[^\dA-Za-z]+/g, '-') + '.md';
}

export class PromptRegistry {
  private readonly agentsDir: string;
  private readonly versionsDir: string;
  private readonly memoryFile: string;
  private readonly workflowHintsFile: string;
  private readonly mainPromptFile: string;

  constructor(private readonly root = getRuntimeRoot()) {
    this.agentsDir = path.join(root, 'agents');
    this.versionsDir = path.join(root, 'evolution', 'versions');
    this.memoryFile = path.join(root, 'evolution', 'memory.md');
    this.workflowHintsFile = path.join(root, 'evolution', 'workflow-hints.md');
    this.mainPromptFile = path.join(this.agentsDir, 'main-brain.md');
  }

  async ensure(): Promise<void> {
    await fs.mkdir(this.agentsDir, { recursive: true });
    await fs.mkdir(this.versionsDir, { recursive: true });
    if (!(await exists(this.mainPromptFile))) {
      await fs.writeFile(this.mainPromptFile, DEFAULT_MAIN_BRAIN_PROMPT + '\n', 'utf8');
    }
    if (!(await exists(this.memoryFile))) {
      await fs.writeFile(this.memoryFile, '# 自进化记忆\n\n', 'utf8');
    }
    if (!(await exists(this.workflowHintsFile))) {
      await fs.writeFile(this.workflowHintsFile, '# Workflow 候选\n\n', 'utf8');
    }
  }

  async getMainBrainPrompt(): Promise<string> {
    await this.ensure();
    return fs.readFile(this.mainPromptFile, 'utf8');
  }

  async getMemory(): Promise<string> {
    await this.ensure();
    return fs.readFile(this.memoryFile, 'utf8');
  }

  async getWorkflowHints(): Promise<string> {
    await this.ensure();
    return fs.readFile(this.workflowHintsFile, 'utf8');
  }

  async listVersions(): Promise<string[]> {
    await this.ensure();
    const entries = await fs.readdir(this.versionsDir);
    return entries.filter(name => name.endsWith('.md')).sort().reverse();
  }

  async appendMainPromptRule(title: string, body: string): Promise<void> {
    await this.backupMainPrompt();
    const block = [
      '',
      '## 自进化规则：' + title,
      body.trim(),
      '',
    ].join('\n');
    await fs.appendFile(this.mainPromptFile, block, 'utf8');
  }

  async appendMemory(title: string, body: string): Promise<void> {
    await this.ensure();
    const line = '- ' + new Date().toISOString() + '｜' + title + '：' + body.trim() + '\n';
    await fs.appendFile(this.memoryFile, line, 'utf8');
  }

  async appendWorkflowHint(title: string, body: string): Promise<void> {
    await this.ensure();
    const block = [
      '## ' + title,
      body.trim(),
      '',
    ].join('\n');
    await fs.appendFile(this.workflowHintsFile, block, 'utf8');
  }

  async rollbackMainPrompt(version?: string): Promise<string> {
    await this.ensure();
    const versions = await this.listVersions();
    const target = version || versions[0];
    if (!target) throw new Error('没有可回滚的主脑 prompt 版本');
    const targetPath = path.join(this.versionsDir, target);
    const relativeTarget = path.relative(this.versionsDir, targetPath);
    if (!relativeTarget || relativeTarget.startsWith('..') || path.isAbsolute(relativeTarget) || !target.endsWith('.md')) {
      throw new Error('非法版本路径');
    }
    if (!(await exists(targetPath))) throw new Error('主脑 prompt 版本不存在');
    await this.backupMainPrompt();
    await fs.copyFile(targetPath, this.mainPromptFile);
    return target;
  }

  private async backupMainPrompt(): Promise<void> {
    await this.ensure();
    await fs.copyFile(this.mainPromptFile, path.join(this.versionsDir, versionName()));
  }
}

let singleton: PromptRegistry | null = null;

export function getPromptRegistry(): PromptRegistry {
  if (!singleton) singleton = new PromptRegistry();
  return singleton;
}
