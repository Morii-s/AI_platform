import { MAIN_AGENT_ID } from 'sema-core/types';
import { loadModelSettings, toModelId } from './modelSettings.js';

const taskId = process.env.POOL_TASK_ID || '';
const workingDir = process.env.POOL_WORKING_DIR || process.cwd();
const agent = JSON.parse(process.env.POOL_AGENT_JSON || '{}') as {
  name?: string;
  prompt?: string;
  tools?: string[] | '*';
  model?: string;
};
const prompt = process.env.POOL_PROMPT || '';
const timeoutMs = Number(process.env.POOL_TIMEOUT_MS || 600_000);
const permissionLevel = process.env.POOL_PERMISSION_LEVEL || 'Ask';

function canAutoApprove(toolName: string): boolean {
  if (permissionLevel === 'Bypass') return true;
  if (permissionLevel === 'Ask') return false;
  const normalized = toolName.toLowerCase();
  const isEdit = /write|edit|patch|create|delete|move|rename/.test(normalized);
  const isShell = /shell|terminal|command|exec|run/.test(normalized);
  return permissionLevel === 'AutoRun' ? isEdit || isShell : isEdit;
}

async function run(): Promise<void> {
  const settings = loadModelSettings();
  if (!settings) {
    throw new Error('未配置模型：请先在网页设置中保存模型配置');
  }

  const mod = await import('sema-core');
  const SemaCore = mod.SemaCore;
  const core = new SemaCore({
    workingDir,
    systemPrompt: agent.prompt || '你是业务 Agent。完成被分配的任务并给出简洁报告。',
    systemPromptMode: 'replace',
    disableBackgroundTasks: true,
  });

  const modelId = toModelId(settings);
  await core.addModel({
    provider: settings.provider,
    modelName: settings.modelName,
    baseURL: settings.baseURL,
    apiKey: settings.apiKey,
    maxTokens: settings.maxTokens,
    contextLength: settings.contextLength,
    adapt: settings.adapt as any,
  }, true);
  await core.applyTaskModel({ main: modelId, quick: modelId });

  const result = await core.createSession();
  if (!result.ok) {
    throw new Error(result.error);
  }
  const session = result.session;
  let finalText = '';
  let finished = false;
  const keepAlive = setInterval(() => {}, 1000);

  const finish = () => {
    if (finished) return;
    finished = true;
    clearInterval(keepAlive);
    console.log(JSON.stringify({ taskId, result: finalText }));
    process.exit(0);
  };

  session.on('message:complete', (data: { agentId: string; content: string }) => {
    if (data.agentId === MAIN_AGENT_ID && data.content) {
      finalText = data.content;
      finish();
    }
  });

  session.on('tool:permission:request', (data: { toolId: string; toolName: string }) => {
    session.respondToToolPermission({
      toolId: data.toolId,
      toolName: data.toolName,
      selected: canAutoApprove(data.toolName) ? 'agree' : 'refuse',
    });
  });

  session.on('state:update', (data: { state: string }) => {
    if (data.state === 'idle' && finalText && !finished) {
      finish();
    }
  });

  const timer = setTimeout(() => {
    clearInterval(keepAlive);
    console.error(`[pool-worker] timeout ${taskId}`);
    process.exit(2);
  }, timeoutMs);
  timer.unref();

  session.processUserInput(prompt);
}

run().catch(error => {
  console.error(`[pool-worker] ${taskId} error: ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
});
