import { useCallback, useEffect, useState } from 'react';

export type EvolutionTarget = 'main-brain.prompt' | 'memory.note' | 'workflow.hint';
export type EvolutionStatus = 'pending' | 'applied' | 'rejected';
export type EvolutionRisk = 'low' | 'medium' | 'high';

export interface EvolutionProposal {
  id: string;
  at: number;
  target: EvolutionTarget;
  type: 'prompt_patch' | 'memory_note' | 'workflow_hint';
  title: string;
  risk: EvolutionRisk;
  rationale: string;
  patch: {
    append: string;
  };
  status: EvolutionStatus;
  appliedAt?: number;
  rejectedAt?: number;
}

export interface EvolutionReflection {
  id: string;
  at: number;
  sessionId: string;
  summary: string;
  observations: string[];
  proposalIds: string[];
}

interface EvolutionSummary {
  prompt: string;
  memory: string;
  workflowHints: string;
  reflections: EvolutionReflection[];
  proposals: EvolutionProposal[];
  versions: string[];
}

const EMPTY: EvolutionSummary = {
  prompt: '',
  memory: '',
  workflowHints: '',
  reflections: [],
  proposals: [],
  versions: [],
};

export function useEvolution() {
  const [summary, setSummary] = useState<EvolutionSummary>(EMPTY);
  const [loading, setLoading] = useState(false);
  const [running, setRunning] = useState(false);
  const [actingId, setActingId] = useState<string | null>(null);
  const [message, setMessage] = useState('');

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/evolution');
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || '进化信息加载失败');
      setSummary({
        prompt: data.prompt || '',
        memory: data.memory || '',
        workflowHints: data.workflowHints || '',
        reflections: data.reflections || [],
        proposals: data.proposals || [],
        versions: data.versions || [],
      });
    } catch (error) {
      setMessage(error instanceof Error ? error.message : '进化信息加载失败');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);

  const run = useCallback(async () => {
    setRunning(true);
    setMessage('');
    try {
      const res = await fetch('/api/evolution/run', { method: 'POST' });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || '反思失败');
      const count = Array.isArray(data.proposals) ? data.proposals.length : 0;
      setMessage(count ? '生成 ' + count + ' 个进化提案' : '已完成反思，没有新增提案');
      await reload();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : '反思失败');
    } finally {
      setRunning(false);
    }
  }, [reload]);

  const act = useCallback(async (id: string, action: 'apply' | 'reject') => {
    setActingId(id);
    setMessage('');
    try {
      const res = await fetch('/api/evolution/proposals/' + encodeURIComponent(id) + '/' + action, { method: 'POST' });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || '提案操作失败');
      setMessage(action === 'apply' ? '提案已应用' : '提案已拒绝');
      await reload();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : '提案操作失败');
    } finally {
      setActingId(null);
    }
  }, [reload]);

  const rollback = useCallback(async () => {
    setMessage('');
    try {
      const res = await fetch('/api/evolution/rollback', { method: 'POST' });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || '回滚失败');
      setMessage('已回滚主脑 prompt：' + data.version);
      await reload();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : '回滚失败');
    }
  }, [reload]);

  return {
    ...summary,
    loading,
    running,
    actingId,
    message,
    reload,
    run,
    apply: (id: string) => act(id, 'apply'),
    reject: (id: string) => act(id, 'reject'),
    rollback,
  };
}
