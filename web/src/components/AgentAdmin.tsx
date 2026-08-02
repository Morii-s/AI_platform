import { FormEvent, useEffect, useState } from 'react';
import { IconPlus, IconRobot, IconTrash } from '@tabler/icons-react';

interface AgentConfigItem {
  name: string;
  description?: string;
  model?: string;
  tools?: string[] | '*';
  locate?: string;
}

const EMPTY = { name: '', description: '', prompt: '', model: 'quick', tools: '', locate: 'project' };

export default function AgentAdmin() {
  const [agents, setAgents] = useState<AgentConfigItem[]>([]);
  const [form, setForm] = useState(EMPTY);
  const [message, setMessage] = useState('');

  const load = async () => {
    try {
      const res = await fetch('/api/agents/config');
      const data = await res.json();
      setAgents(data.agents || []);
      setMessage('');
    } catch {
      setMessage('Agent 列表加载失败');
    }
  };

  useEffect(() => {
    load();
  }, []);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const name = form.name.trim();
    if (!name) return;
    const tools = form.tools.trim() === '*' ? '*' : form.tools.split(',').map(s => s.trim()).filter(Boolean);
    try {
      const res = await fetch('/api/agents/config', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          name,
          description: form.description.trim(),
          prompt: form.prompt.trim(),
          model: form.model,
          tools,
          locate: form.locate,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || 'Agent 添加失败');
      setForm(EMPTY);
      setMessage('Agent 配置已添加');
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Agent 添加失败');
    }
  };

  const remove = async (name: string) => {
    try {
      const res = await fetch(`/api/agents/config/${encodeURIComponent(name)}`, { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || 'Agent 删除失败');
      setMessage('Agent 配置已删除');
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Agent 删除失败');
    }
  };

  return (
    <div className="settings-section">
      <div className="settings-section-title">业务 Agent</div>
      {agents.length === 0 ? (
        <div className="settings-empty">暂无 Agent 配置</div>
      ) : (
        <div className="agent-admin-list">
          {agents.map(agent => (
            <div className="agent-admin-row" key={agent.name}>
              <span className="agent-admin-icon"><IconRobot size={14} stroke={1.75} /></span>
              <div className="agent-admin-main">
                <div className="agent-admin-name">{agent.name}</div>
                <div className="agent-admin-meta">
                  {agent.model || 'quick'} · {Array.isArray(agent.tools) ? agent.tools.join(', ') : agent.tools || 'all'}
                </div>
              </div>
              {agent.locate !== 'builtin' && (
                <button className="mini-btn" onClick={() => remove(agent.name)} aria-label="删除 Agent">
                  <IconTrash size={14} stroke={1.75} />
                </button>
              )}
            </div>
          ))}
        </div>
      )}
      <form className="settings-form" onSubmit={submit}>
        <div className="settings-grid">
          <label className="settings-field">
            <span>名称</span>
            <input value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} placeholder="qa-agent" required />
          </label>
          <label className="settings-field">
            <span>模型</span>
            <select value={form.model} onChange={e => setForm(f => ({ ...f, model: e.target.value }))}>
              <option value="main">main</option>
              <option value="quick">quick</option>
            </select>
          </label>
        </div>
        <label className="settings-field">
          <span>描述</span>
          <input value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} placeholder="负责测试与质量检查" required />
        </label>
        <label className="settings-field">
          <span>提示词</span>
          <textarea value={form.prompt} onChange={e => setForm(f => ({ ...f, prompt: e.target.value }))} placeholder="你是 QA Agent..." required />
        </label>
        <div className="settings-grid">
          <label className="settings-field">
            <span>工具（逗号分隔，* 全部）</span>
            <input value={form.tools} onChange={e => setForm(f => ({ ...f, tools: e.target.value }))} placeholder="search_files, view_file" />
          </label>
          <label className="settings-field">
            <span>位置</span>
            <select value={form.locate} onChange={e => setForm(f => ({ ...f, locate: e.target.value }))}>
              <option value="project">project</option>
              <option value="user">user</option>
            </select>
          </label>
        </div>
        <div className="settings-actions">
          <button type="submit" className="btn btn--primary">
            <IconPlus size={15} stroke={1.75} />
            添加 Agent
          </button>
        </div>
      </form>
      {message && <div className="settings-message">{message}</div>}
    </div>
  );
}
