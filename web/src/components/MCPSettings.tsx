import { FormEvent, useEffect, useState } from 'react';
import { IconPlus, IconServer, IconTrash } from '@tabler/icons-react';

interface MCPServer {
  config?: {
    name: string;
    transport: string;
    command?: string;
    url?: string;
    useTools?: string[] | null;
  };
  name?: string;
  transport?: string;
  status?: boolean;
  connectStatus?: string;
  error?: string;
}

const EMPTY = { name: '', transport: 'stdio', command: '', args: '', url: '', useTools: '' };

export default function MCPSettings() {
  const [servers, setServers] = useState<MCPServer[]>([]);
  const [form, setForm] = useState(EMPTY);
  const [message, setMessage] = useState('');

  const load = async () => {
    try {
      const res = await fetch('/api/mcp');
      const data = await res.json();
      setServers(data.servers || []);
      setMessage('');
    } catch {
      setMessage('MCP 列表加载失败');
    }
  };

  useEffect(() => {
    load();
  }, []);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const name = form.name.trim();
    if (!name) return;
    const args = form.args.split(',').map(s => s.trim()).filter(Boolean);
    const useTools = form.useTools.trim() === '*' ? '*' : form.useTools.split(',').map(s => s.trim()).filter(Boolean);
    try {
      const res = await fetch('/api/mcp', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          name,
          transport: form.transport,
          command: form.command.trim() || undefined,
          args,
          url: form.url.trim() || undefined,
          useTools: Array.isArray(useTools) ? useTools : null,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || 'MCP 添加失败');
      setForm(EMPTY);
      setMessage('MCP 服务已添加');
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'MCP 添加失败');
    }
  };

  const remove = async (name: string) => {
    try {
      const res = await fetch(`/api/mcp/${encodeURIComponent(name)}`, { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || 'MCP 删除失败');
      setMessage('MCP 服务已删除');
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'MCP 删除失败');
    }
  };

  return (
    <div className="settings-section">
      <div className="settings-section-title">MCP 服务</div>
      {servers.length === 0 ? (
        <div className="settings-empty">暂无 MCP 服务</div>
      ) : (
        <div className="mcp-list">
          {servers.map(server => {
            const config = server.config ?? server;
            const name = config.name || server.name || '';
            return (
              <div className="mcp-row" key={name}>
                <span className="mcp-icon"><IconServer size={14} stroke={1.75} /></span>
                <div className="mcp-main">
                  <div className="mcp-name">{name}</div>
                  <div className="mcp-meta">
                    {config.transport || server.transport || 'stdio'} · {server.connectStatus || (server.status ? 'enabled' : 'disabled')}
                  </div>
                </div>
                <button className="mini-btn" onClick={() => remove(name)} aria-label="删除 MCP 服务">
                  <IconTrash size={14} stroke={1.75} />
                </button>
              </div>
            );
          })}
        </div>
      )}
      <form className="settings-form" onSubmit={submit}>
        <div className="settings-grid">
          <label className="settings-field">
            <span>服务名称</span>
            <input value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} placeholder="my-mcp" required />
          </label>
          <label className="settings-field">
            <span>传输类型</span>
            <select value={form.transport} onChange={e => setForm(f => ({ ...f, transport: e.target.value }))}>
              <option value="stdio">stdio</option>
              <option value="sse">sse</option>
              <option value="http">http</option>
            </select>
          </label>
        </div>
        <label className="settings-field">
          <span>命令</span>
          <input value={form.command} onChange={e => setForm(f => ({ ...f, command: e.target.value }))} placeholder="npx -y @modelcontextprotocol/server-xxx" />
        </label>
        <label className="settings-field">
          <span>参数（逗号分隔）</span>
          <input value={form.args} onChange={e => setForm(f => ({ ...f, args: e.target.value }))} placeholder="--token, env:TOKEN" />
        </label>
        <label className="settings-field">
          <span>URL（sse / http）</span>
          <input value={form.url} onChange={e => setForm(f => ({ ...f, url: e.target.value }))} placeholder="http://localhost:8080/mcp" />
        </label>
        <label className="settings-field">
          <span>可用工具（逗号分隔，* 表示全部）</span>
          <input value={form.useTools} onChange={e => setForm(f => ({ ...f, useTools: e.target.value }))} placeholder="tool_a, tool_b" />
        </label>
        <div className="settings-actions">
          <button type="submit" className="btn btn--primary">
            <IconPlus size={15} stroke={1.75} />
            添加 MCP
          </button>
        </div>
      </form>
      {message && <div className="settings-message">{message}</div>}
    </div>
  );
}
