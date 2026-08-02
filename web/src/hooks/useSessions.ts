import { useCallback, useEffect, useState } from 'react';
import type { SessionInfo } from '../types';

export function useSessions() {
  const [sessions, setSessions] = useState<SessionInfo[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const reload = useCallback(async () => {
    try {
      const res = await fetch('/api/sessions');
      const data = await res.json();
      setSessions(data.sessions || []);
      setError('');
    } catch {
      setError('会话列表加载失败');
    }
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);

  const create = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/sessions', { method: 'POST' });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data.error || '会话创建失败');
      }
      await reload();
      return data.session as SessionInfo;
    } catch (error) {
      setError(error instanceof Error ? error.message : '会话创建失败');
      return null;
    } finally {
      setLoading(false);
    }
  }, [reload]);

  const activate = useCallback(async (sessionId: string) => {
    try {
      const res = await fetch('/api/sessions/activate', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ sessionId }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data.error || '切换会话失败');
      }
      await reload();
      return true;
    } catch (error) {
      setError(error instanceof Error ? error.message : '切换会话失败');
      return false;
    }
  }, [reload]);

  const remove = useCallback(async (sessionId: string) => {
    try {
      const res = await fetch(`/api/sessions/${encodeURIComponent(sessionId)}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data.error || '删除会话失败');
      }
      await reload();
      return true;
    } catch (error) {
      setError(error instanceof Error ? error.message : '删除会话失败');
      return false;
    }
  }, [reload]);

  return { sessions, loading, error, reload, create, activate, remove };
}
