import { useEffect, useRef } from 'react';
import { IconLayoutSidebarRight, IconMenu2 } from '@tabler/icons-react';
import type { AgentState, ChatMessage, ConnectionStatus, PermissionRequest } from '../types';
import MessageBubble from './MessageBubble';
import Composer from './Composer';
import EmptyState from './EmptyState';
import PermissionCard from './PermissionCard';

interface ChatWindowProps {
  messages: ChatMessage[];
  agents: AgentState[];
  sessionId: string;
  permission: PermissionRequest | null;
  status: ConnectionStatus;
  processing: boolean;
  railOpen: boolean;
  onSend: (content: string) => void;
  onPermission: (selected: string) => void;
  onStop: () => void;
  onOpenSidebar: () => void;
  onToggleRail: () => void;
}

export default function ChatWindow({
  messages,
  agents,
  sessionId,
  permission,
  status,
  processing,
  railOpen,
  onSend,
  onPermission,
  onStop,
  onOpenSidebar,
  onToggleRail,
}: ChatWindowProps) {
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = scrollRef.current;
    if (el && (messages.length > 0 || permission || processing)) el.scrollTop = el.scrollHeight;
  }, [messages, permission, processing]);

  const statusText = status === 'connected' ? (processing ? '处理中' : '在线') : status === 'connecting' ? '连接中' : '已断开';

  return (
    <main className={`chat-shell${processing ? ' is-processing' : ''}`}>
      <header className="chat-head">
        <div className="chat-head-left">
          <button className="icon-btn menu-btn" onClick={onOpenSidebar} aria-label="打开侧栏">
            <IconMenu2 size={19} stroke={1.75} />
          </button>
          <div>
            <div className="chat-title">任务工作台</div>
            <div className="chat-sub"><span className="live-mark" aria-hidden="true" />主脑在线 · {sessionId.slice(0, 12)} · {agents.length - 1} 个执行 Agent</div>
          </div>
        </div>
        <div className="chat-head-right">
          <span className={`conn-pill conn-pill--${status}`}>{statusText}</span>
          <button
            className={`icon-btn rail-toggle${railOpen ? ' is-active' : ''}`}
            onClick={onToggleRail}
            aria-label="切换调度台"
            title="切换调度台"
          >
            <IconLayoutSidebarRight size={18} stroke={1.75} />
          </button>
        </div>
      </header>

      <div className="chat-scroll" ref={scrollRef}>
        {messages.length === 0 ? (
          <EmptyState onPick={onSend} />
        ) : (
          <div className="message-list">
            {messages.map(message => (
              <MessageBubble key={message.id} message={message} />
            ))}
            {permission && (
              <div className="permission-wrap">
                <PermissionCard permission={permission} onRespond={onPermission} />
              </div>
            )}
          </div>
        )}
      </div>

      <Composer
        processing={processing}
        disabled={status !== 'connected'}
        onSend={onSend}
        onStop={onStop}
      />
    </main>
  );
}
