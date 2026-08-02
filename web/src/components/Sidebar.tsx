import { useMemo, useState } from 'react';
import {
  IconBook2,
  IconBrain,
  IconChartBar,
  IconCode,
  IconMessage,
  IconPlus,
  IconSettings,
  IconTrash,
  IconX,
} from '@tabler/icons-react';
import type { AgentState, ConnectionStatus } from '../types';
import { StatusDot } from './StatusDot';
import SettingsPanel from './SettingsPanel';
import { useSettings } from '../hooks/useSettings';
import { useSessions } from '../hooks/useSessions';

interface SidebarProps {
  open: boolean;
  agents: AgentState[];
  status: ConnectionStatus;
  processing: boolean;
  mode: 'demo' | 'core' | 'unknown';
  onClose: () => void;
  onReconnect: () => void;
}

const AGENT_ICONS: Record<string, typeof IconBrain> = {
  'main-brain': IconBrain,
  'dev-agent': IconCode,
  'data-agent': IconChartBar,
  'wiki-agent': IconBook2,
};

function agentIcon(id: string) {
  return AGENT_ICONS[id] ?? IconBrain;
}

export default function Sidebar({ open, agents, status, processing, mode, onClose, onReconnect }: SidebarProps) {
  const [settingsOpen, setSettingsOpen] = useState(false);
  const settings = useSettings();
  const sessions = useSessions();
  const handleSwitchMode = async (next: 'core' | 'demo') => {
    const saved = await settings.save();
    if (!saved) return;
    const actual = await settings.switchMode(next);
    if (actual) onReconnect();
  };
  const statusText = useMemo(() => {
    if (status === 'connected') return processing ? '处理中' : '在线';
    if (status === 'connecting') return '连接中';
    return '已断开';
  }, [status, processing]);

  const modeText = mode === 'core' ? 'sema-core' : mode === 'demo' ? '演示模式' : '未知';

  return (
    <aside className={`sidebar${open ? ' is-open' : ''}`}>
      <div className="sidebar-head">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">S</span>
          <div>
            <div className="brand-name">Jarvis 中台</div>
            <div className="brand-sub">AI Platform Console</div>
          </div>
        </div>
        <button className="icon-btn sidebar-close" onClick={onClose} aria-label="关闭侧栏">
          <IconX size={18} stroke={1.75} />
        </button>
      </div>

      <div className="sidebar-scroll">
        <div className="section">
          <div className="section-title">
            <span>会话</span>
            <button className="mini-btn" aria-label="新建会话" title="新建会话" onClick={() => sessions.create()} disabled={sessions.loading}>
              <IconPlus size={15} stroke={1.75} />
            </button>
          </div>
          <div className="session-list">
            {sessions.sessions.map(session => (
              <div
                className={`session-row${session.active ? ' is-active' : ''}`}
                key={session.sessionId}
                onClick={() => sessions.activate(session.sessionId)}
              >
                <span className="session-icon"><IconMessage size={16} stroke={1.75} /></span>
                <div className="session-meta">
                  <div className="session-name">{session.active ? '当前会话' : '历史会话'}</div>
                  <div className="session-id">{session.sessionId}</div>
                </div>
                {session.active ? (
                  <span className="conn-pill conn-pill--connected">当前</span>
                ) : (
                  <button
                    className="mini-btn session-delete"
                    aria-label="删除会话"
                    title="删除会话"
                    onClick={e => {
                      e.stopPropagation();
                      sessions.remove(session.sessionId);
                    }}
                  >
                    <IconTrash size={14} stroke={1.75} />
                  </button>
                )}
              </div>
            ))}
            {sessions.sessions.length === 0 && <div className="session-empty">暂无会话</div>}
            {sessions.error && <div className="session-empty">{sessions.error}</div>}
          </div>
        </div>

        <div className="section">
          <div className="section-title"><span>Agent 编制</span></div>
          <div className="agent-list">
            {agents.map(agent => {
              const Icon = agentIcon(agent.id);
              return (
                <div className={`agent-row agent-row--${agent.role}`} key={agent.id}>
                  <span className="agent-icon"><Icon size={15} stroke={1.75} /></span>
                  <div className="agent-meta">
                    <div className="agent-name-row">
                      <span className="agent-name">{agent.label}</span>
                      <span className="agent-role">{agent.role === 'brain' ? '主脑' : '业务'}</span>
                    </div>
                    <div className="agent-status-line">
                      {agent.status === 'working' ? (agent.title ?? '执行中') : agent.status === 'done' ? '已完成' : agent.status === 'error' ? '异常' : '就绪'}
                    </div>
                  </div>
                  <StatusDot status={agent.status} pulse={agent.status === 'working'} />
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <div className="sidebar-foot">
        <div className="foot-mode">
          <span className={`mode-badge mode-badge--${mode}`}>{modeText}</span>
          <span className="foot-version">sema-core 2.0.11</span>
        </div>
        <div className="foot-actions">
          <button
            className={`icon-btn${settingsOpen ? ' is-active' : ''}`}
            onClick={() => {
              setSettingsOpen(v => {
                if (!v) settings.reload();
                return !v;
              });
            }}
            aria-label="设置"
            title="设置"
          >
            <IconSettings size={17} stroke={1.75} />
          </button>
        </div>
        {settingsOpen && (
          <SettingsPanel
            settings={settings.settings}
            hasApiKey={settings.hasApiKey}
            mode={mode}
            saving={settings.saving}
            message={settings.message}
            onChange={settings.update}
            onSave={settings.save}
            onSwitchMode={handleSwitchMode}
            onReconnect={onReconnect}
          />
        )}
      </div>
    </aside>
  );
}
