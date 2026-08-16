import { randomUUID } from 'node:crypto';
import { EventStore } from './EventStore.js';
import { getPromptRegistry, PromptRegistry } from './PromptRegistry.js';
import {
  EvolutionLogEvent,
  EvolutionProposal,
  EvolutionReflection,
  EvolutionSummary,
} from './types.js';

function truncate(value: string, limit = 1800): string {
  return value.length > limit ? value.slice(0, limit) + '…' : value;
}

function safePayload(value: unknown): unknown {
  try {
    return JSON.parse(JSON.stringify(value, (key, inner) => {
      if (/apiKey|token|secret|password/i.test(key)) return '[redacted]';
      if (typeof inner === 'string') return truncate(inner);
      return inner;
    }));
  } catch {
    return String(value);
  }
}

function eventText(event: EvolutionLogEvent): string {
  const payload = event.payload as Record<string, unknown>;
  if (typeof payload?.content === 'string') return payload.content;
  if (typeof payload?.text === 'string') return payload.text;
  if (typeof payload?.message === 'string') return payload.message;
  return '';
}

function includesAny(text: string, words: string[]): boolean {
  return words.some(word => text.includes(word));
}

export class EvolutionManager {
  private mutationQueue: Promise<void> = Promise.resolve();
  constructor(
    private readonly store = new EventStore(),
    private readonly prompts: PromptRegistry = getPromptRegistry(),
  ) {}

  async recordServerEvent(event: { type?: string }, sessionId: string): Promise<void> {
    await this.record('server', event.type || 'unknown', event, sessionId);
  }

  async recordClientEvent(type: string, payload: unknown, sessionId: string): Promise<void> {
    await this.record('client', type, payload, sessionId || 'global');
  }

  async getSummary(): Promise<EvolutionSummary> {
    const [prompt, memory, workflowHints, reflections, proposals, versions] = await Promise.all([
      this.prompts.getMainBrainPrompt(),
      this.prompts.getMemory(),
      this.prompts.getWorkflowHints(),
      this.store.listReflections(12),
      this.store.listProposals(80),
      this.prompts.listVersions(),
    ]);
    return { prompt, memory, workflowHints, reflections: reflections.reverse(), proposals: proposals.reverse(), versions };
  }

  async runReflection(): Promise<{ reflection: EvolutionReflection; proposals: EvolutionProposal[] }> {
    return this.enqueueMutation(() => this.runReflectionInternal());
  }

  private async runReflectionInternal(): Promise<{ reflection: EvolutionReflection; proposals: EvolutionProposal[] }> {
    const events = await this.store.listEvents(240);
    const existing = await this.store.listProposals(200);
    const latest = events[events.length - 1];
    const sessionId = latest?.sessionId || 'global';
    const userMessages = events
      .filter(event => event.source === 'client' && event.type === 'message')
      .map(eventText)
      .filter(Boolean);
    const corpus = userMessages.join('\n').toLowerCase();
    const agentStarts = events.filter(event => event.type === 'task:agent:start' || event.type === 'agent:update').length;
    const toolEvents = events.filter(event => event.type === 'tool:execution:complete' || event.type === 'activity').length;
    const permissions = events.filter(event => event.type === 'permission:request').length;
    const proposals: EvolutionProposal[] = [];

    const addProposal = (proposal: Omit<EvolutionProposal, 'id' | 'at' | 'status'>) => {
      const alreadyRecorded = existing.some(item =>
        item.status !== 'rejected' &&
        item.target === proposal.target &&
        item.title === proposal.title &&
        item.patch.append === proposal.patch.append
      ) || proposals.some(item => item.target === proposal.target && item.title === proposal.title);
      if (alreadyRecorded) return;
      proposals.push({
        ...proposal,
        id: 'evo-' + randomUUID(),
        at: Date.now(),
        status: 'pending',
      });
    };

    if (includesAny(corpus, ['探索', '架构', '代码', '仓库', 'repo', '模块'])) {
      addProposal({
        target: 'main-brain.prompt',
        type: 'prompt_patch',
        title: '代码探索默认框架',
        risk: 'medium',
        rationale: '用户近期在探索代码或架构。主脑需要稳定输出模块地图、入口、运行方式和风险点，再进入实现建议。',
        patch: {
          append: [
            '当用户要求探索代码库、梳理模块或理解架构时，先完成以下顺序：',
            '1. 说明仓库/目录分层与每块职责。',
            '2. 标出运行入口、核心数据流、主要配置和外部依赖。',
            '3. 给出当前可验证结果，例如构建、测试或 smoke check。',
            '4. 再建议 2-4 个可以继续深入的方向。',
          ].join('\n'),
        },
      });
    }

    if (includesAny(corpus, ['自进化', '进化', '反思', '学习', '沉淀'])) {
      addProposal({
        target: 'main-brain.prompt',
        type: 'prompt_patch',
        title: '自进化审批边界',
        risk: 'medium',
        rationale: '用户正在设计主 Agent 自进化能力。需要让主脑默认生成可审核提案，而不是直接修改关键配置。',
        patch: {
          append: [
            '涉及自进化时，先把发现拆成“记忆、prompt、workflow、代码能力”四类。',
            '低风险记忆可以建议自动沉淀；prompt、workflow、Agent 配置和源码修改必须形成提案并等待用户批准。',
            '每个提案都要写明收益、风险、回滚方式和适用场景。',
          ].join('\n'),
        },
      });
    }

    if (permissions > 0) {
      addProposal({
        target: 'main-brain.prompt',
        type: 'prompt_patch',
        title: '权限请求前置说明',
        risk: 'low',
        rationale: '近期会话出现权限请求。主脑应在高风险工具调用前说明目的、目标文件和回滚思路。',
        patch: {
          append: '在触发需要权限的工具前，先用一句话说明要改什么、为什么改、失败时如何回滚。',
        },
      });
    }

    if (includesAny(corpus, ['构建', 'build', '测试', 'test', '验证', '运行'])) {
      addProposal({
        target: 'workflow.hint',
        type: 'workflow_hint',
        title: '代码修改后的验证套路',
        risk: 'low',
        rationale: '用户多次关注构建和验证，可以沉淀成修改后的默认 checklist。',
        patch: {
          append: [
            '代码修改完成后优先执行：',
            '- npm run build 或当前包的类型检查。',
            '- 关键入口 smoke test。',
            '- 若改前端，启动本地服务并检查桌面与移动视口。',
          ].join('\n'),
        },
      });
    }

    const latestUserMessage = userMessages[userMessages.length - 1];
    if (latestUserMessage) {
      addProposal({
        target: 'memory.note',
        type: 'memory_note',
        title: '最近任务偏好',
        risk: 'low',
        rationale: '沉淀最近一次明确偏好，帮助主脑后续更快进入正确上下文。',
        patch: {
          append: '用户最近关注：' + truncate(latestUserMessage, 240),
        },
      });
    }

    const observations = [
      '用户消息 ' + userMessages.length + ' 条，业务/状态事件 ' + agentStarts + ' 次，工具/活动事件 ' + toolEvents + ' 次。',
      permissions > 0 ? '本轮观察到 ' + permissions + ' 次权限请求，应继续保持人工审批边界。' : '暂未观察到权限请求，当前任务更偏分析或界面配置。',
      proposals.length > 0 ? '生成 ' + proposals.length + ' 个待审核进化提案。' : '没有生成新的提案，现有规则已经覆盖这轮行为。',
    ];

    const reflection: EvolutionReflection = {
      id: 'ref-' + randomUUID(),
      at: Date.now(),
      sessionId,
      summary: '最近会话更偏向个人中台搭建、自进化策略和工程验证。主脑应优先沉淀可审核规则，而不是直接扩大权限。',
      observations,
      proposalIds: proposals.map(proposal => proposal.id),
    };

    await this.store.appendReflection(reflection);
    await this.store.appendProposals(proposals);
    return { reflection, proposals };
  }

  async applyProposal(id: string): Promise<EvolutionProposal> {
    return this.enqueueMutation(() => this.applyProposalInternal(id));
  }

  private async applyProposalInternal(id: string): Promise<EvolutionProposal> {
    const proposals = await this.store.listProposals(1000);
    const proposal = proposals.find(item => item.id === id);
    if (!proposal) throw new Error('进化提案不存在');
    if (proposal.status !== 'pending') throw new Error('只能应用待审核提案');

    if (proposal.target === 'main-brain.prompt') {
      await this.prompts.appendMainPromptRule(proposal.title, proposal.patch.append);
    } else if (proposal.target === 'memory.note') {
      await this.prompts.appendMemory(proposal.title, proposal.patch.append);
    } else {
      await this.prompts.appendWorkflowHint(proposal.title, proposal.patch.append);
    }

    return this.store.updateProposal(id, { status: 'applied', appliedAt: Date.now() });
  }

  async rejectProposal(id: string): Promise<EvolutionProposal> {
    return this.enqueueMutation(() => this.rejectProposalInternal(id));
  }

  private async rejectProposalInternal(id: string): Promise<EvolutionProposal> {
    const proposals = await this.store.listProposals(1000);
    const proposal = proposals.find(item => item.id === id);
    if (!proposal) throw new Error('进化提案不存在');
    if (proposal.status !== 'pending') throw new Error('只能拒绝待审核提案');
    return this.store.updateProposal(id, { status: 'rejected', rejectedAt: Date.now() });
  }

  async rollbackPrompt(version?: string): Promise<{ version: string }> {
    return this.enqueueMutation(async () => ({ version: await this.prompts.rollbackMainPrompt(version) }));
  }

  private async record(source: 'client' | 'server', type: string, payload: unknown, sessionId: string): Promise<void> {
    try {
      await this.store.appendEvent({
        id: 'evt-' + randomUUID(),
        at: Date.now(),
        sessionId,
        source,
        type,
        payload: safePayload(payload),
      });
    } catch (error) {
      console.error('[evolution] 事件记录失败:', error);
    }
  }

  private enqueueMutation<T>(operation: () => Promise<T>): Promise<T> {
    const result = this.mutationQueue.then(operation, operation);
    this.mutationQueue = result.then(() => undefined, () => undefined);
    return result;
  }
}
