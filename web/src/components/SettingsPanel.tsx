import { FormEvent, useEffect, useState } from 'react';
import { IconCheck, IconRefresh } from '@tabler/icons-react';
import type { ModelSettingsForm } from '../hooks/useSettings';
import MCPSettings from './MCPSettings';
import AgentAdmin from './AgentAdmin';

interface SettingsPanelProps {
  settings: ModelSettingsForm;
  hasApiKey: boolean;
  mode: 'demo' | 'core' | 'unknown';
  saving: boolean;
  message: string;
  onChange: (patch: Partial<ModelSettingsForm>) => void;
  onSave: () => void;
  onSwitchMode: (next: 'core' | 'demo') => void;
  onReconnect: () => void;
}

export default function SettingsPanel({ settings, hasApiKey, mode, saving, message, onChange, onSave, onSwitchMode, onReconnect }: SettingsPanelProps) {
  const [permissionLevel, setPermissionLevel] = useState('Ask');
  const [permissionMessage, setPermissionMessage] = useState('');

  useEffect(() => {
    fetch('/api/settings/permission')
      .then(r => r.json())
      .then(data => {
        if (data.level) setPermissionLevel(data.level);
      })
      .catch(() => setPermissionMessage('权限档位加载失败'));
  }, []);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    onSave();
  };

  const savePermission = async () => {
    setPermissionMessage('');
    try {
      const res = await fetch('/api/settings/permission', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ level: permissionLevel }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || '权限档位保存失败');
      setPermissionMessage('权限档位已保存');
    } catch (error) {
      setPermissionMessage(error instanceof Error ? error.message : '权限档位保存失败');
    }
  };

  return (
    <div className="settings-pop">
      <div className="settings-pop-title">模型设置</div>
      <form className="settings-form" onSubmit={submit}>
        <label className="settings-field">
          <span>模型名称</span>
          <input
            value={settings.modelName}
            onChange={e => onChange({ modelName: e.target.value })}
            placeholder="deepseek-v4-flash"
            required
          />
        </label>
        <div className="settings-grid">
          <label className="settings-field">
            <span>服务商</span>
            <input
              value={settings.provider}
              onChange={e => onChange({ provider: e.target.value })}
              placeholder="deepseek"
              required
            />
          </label>
          <label className="settings-field">
            <span>适配器</span>
            <select value={settings.adapt} onChange={e => onChange({ adapt: e.target.value })}>
              <option value="anthropic">Anthropic</option>
              <option value="openai">OpenAI</option>
            </select>
          </label>
        </div>
        <label className="settings-field">
          <span>Base URL</span>
          <input
            value={settings.baseURL}
            onChange={e => onChange({ baseURL: e.target.value })}
            placeholder="https://api.example.com/v1"
            required
          />
        </label>
        <label className="settings-field">
          <span>API Key</span>
          <input
            type="password"
            value={settings.apiKey}
            onChange={e => onChange({ apiKey: e.target.value })}
            placeholder={hasApiKey ? '已保存，留空保持不变' : 'sk-...'}
            autoComplete="off"
          />
        </label>
        <div className="settings-grid">
          <label className="settings-field">
            <span>Max Tokens</span>
            <input
              type="number"
              min={1}
              value={settings.maxTokens}
              onChange={e => onChange({ maxTokens: Number(e.target.value) })}
            />
          </label>
          <label className="settings-field">
            <span>上下文长度</span>
            <input
              type="number"
              min={1}
              value={settings.contextLength}
              onChange={e => onChange({ contextLength: Number(e.target.value) })}
            />
          </label>
        </div>
        {message && <div className="settings-message">{message}</div>}
        <div className="settings-actions">
          <button type="button" className="btn btn--ghost" onClick={onReconnect}>
            <IconRefresh size={15} stroke={1.75} />
            刷新连接
          </button>
          <button type="submit" className="btn btn--primary" disabled={saving}>
            <IconCheck size={15} stroke={1.75} />
            {saving ? '保存中' : '保存模型配置'}
          </button>
        </div>
      </form>
      {mode !== 'unknown' && (
        <button
          type="button"
          className="btn btn--ghost btn--block"
          onClick={() => onSwitchMode(mode === 'demo' ? 'core' : 'demo')}
          disabled={saving}
        >
          {mode === 'demo' ? '启用真机模式' : '切回演示模式'}
        </button>
      )}
      <div className="settings-section">
        <div className="settings-section-title">权限档位</div>
        <div className="settings-inline">
          <select value={permissionLevel} onChange={e => setPermissionLevel(e.target.value)}>
            <option value="Ask">Ask</option>
            <option value="AutoEdit">AutoEdit</option>
            <option value="AutoRun">AutoRun</option>
            <option value="Bypass">Bypass</option>
          </select>
          <button type="button" className="btn btn--ghost" onClick={savePermission}>
            保存
          </button>
        </div>
        {permissionMessage && <div className="settings-message">{permissionMessage}</div>}
      </div>
      <MCPSettings />
      <AgentAdmin />
    </div>
  );
}
