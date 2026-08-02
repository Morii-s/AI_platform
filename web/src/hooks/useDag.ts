import { useCallback, useEffect, useState } from 'react';

export interface DagTaskState {
  id: string;
  agent: string;
  prompt: string;
  dependsOn: string[];
  status: 'registered' | 'running' | 'done' | 'error' | 'stopped';
  result?: string;
  error?: string;
}

export interface DagRun {
  id: string;
  goal: string;
  status: 'running' | 'done' | 'error' | 'stopped';
  createdAt: number;
  completedAt?: number;
  tasks: DagTaskState[];
}

export function useDag() {
  const [runs, setRuns] = useState<DagRun[]>([]);
  const [error, setError] = useState('');

  const reload = useCallback(async () => {
    try {
      const res = await fetch('/api/dag/runs');
      const data = await res.json();
      setRuns(data.runs || []);
      setError('');
    } catch {
      setError('DAG 列表加载失败');
    }
  }, []);

  useEffect(() => {
    reload();
    const timer = setInterval(reload, 2000);
    return () => clearInterval(timer);
  }, [reload]);

  const stopRun = useCallback(async (runId: string) => {
    try {
      await fetch(`/api/dag/runs/${encodeURIComponent(runId)}/stop`, { method: 'POST' });
      await reload();
    } catch {
      setError('停止 DAG 失败');
    }
  }, [reload]);

  return { runs, error, stopRun, reload };
}
