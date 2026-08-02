import { useCallback, useEffect, useState } from 'react';

export interface ModelSettingsForm {
  provider: string;
  modelName: string;
  baseURL: string;
  apiKey: string;
  adapt: string;
  maxTokens: number;
  contextLength: number;
}

const EMPTY: ModelSettingsForm = {
  provider: '',
  modelName: '',
  baseURL: '',
  apiKey: '',
  adapt: 'openai',
  maxTokens: 32000,
  contextLength: 128000,
};

export function useSettings() {
  const [settings, setSettings] = useState<ModelSettingsForm>(EMPTY);
  const [hasApiKey, setHasApiKey] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');

  const reload = useCallback(async () => {
    try {
      const res = await fetch('/api/settings');
      const data = await res.json();
      setHasApiKey(Boolean(data.model?.hasApiKey));
      setSettings(prev => ({
        ...prev,
        provider: data.model?.provider ?? prev.provider,
        modelName: data.model?.modelName ?? prev.modelName,
        baseURL: data.model?.baseURL ?? prev.baseURL,
        adapt: data.model?.adapt ?? prev.adapt,
        maxTokens: data.model?.maxTokens ?? prev.maxTokens,
        contextLength: data.model?.contextLength ?? prev.contextLength,
      }));
    } catch {
      setMessage('设置加载失败');
    }
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);

  const update = useCallback((patch: Partial<ModelSettingsForm>) => {
    setSettings(prev => ({ ...prev, ...patch }));
  }, []);

  const save = useCallback(async (): Promise<boolean> => {
    setSaving(true);
    setMessage('');
    try {
      const res = await fetch('/api/settings/model', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(settings),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data.error || '保存失败');
      }
      setMessage(data.applied ? '模型配置已生效' : '已保存，启用真机模式后生效');
      if (data.applied) setHasApiKey(true);
      return true;
    } catch (error) {
      setMessage(error instanceof Error ? error.message : '保存失败');
      return false;
    } finally {
      setSaving(false);
    }
  }, [settings]);

  const switchMode = useCallback(async (next: 'core' | 'demo') => {
    setSaving(true);
    setMessage('');
    try {
      const res = await fetch('/api/settings/mode', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ mode: next }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data.error || '模式切换失败');
      }
      return data.mode as 'core' | 'demo';
    } catch (error) {
      setMessage(error instanceof Error ? error.message : '模式切换失败');
      return null;
    } finally {
      setSaving(false);
    }
  }, []);

  return { settings, update, hasApiKey, saving, message, save, reload, switchMode };
}
