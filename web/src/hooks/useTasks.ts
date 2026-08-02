import { useCallback, useEffect, useState } from 'react';

export interface TaskItem {
  taskId: string;
  type: string;
  command: string;
  status: string;
  agentType?: string;
  foreground?: boolean;
  startTime: number;
  endTime?: number;
}

export function useTasks() {
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [error, setError] = useState('');

  const reload = useCallback(async () => {
    try {
      const res = await fetch('/api/tasks');
      const data = await res.json();
      setTasks(data.tasks || []);
      setError('');
    } catch {
      setError('任务列表加载失败');
    }
  }, []);

  useEffect(() => {
    reload();
    const timer = setInterval(reload, 2000);
    return () => clearInterval(timer);
  }, [reload]);

  const stopTask = useCallback(async (taskId: string) => {
    try {
      await fetch(`/api/tasks/${encodeURIComponent(taskId)}/stop`, { method: 'POST' });
      await reload();
    } catch {
      setError('停止任务失败');
    }
  }, [reload]);

  return { tasks, error, stopTask, reload };
}
