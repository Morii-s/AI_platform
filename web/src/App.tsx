import { useState } from 'react';
import { useChat } from './hooks/useChat';
import Sidebar from './components/Sidebar';
import ChatWindow from './components/ChatWindow';
import DispatchRail from './components/DispatchRail';

export default function App() {
  const chat = useChat();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [railOpen, setRailOpen] = useState(() => window.innerWidth > 1080);

  return (
    <div className={`app${railOpen ? '' : ' rail-collapsed'}${chat.processing ? ' is-processing' : ''}`}>
      {railOpen && (
        <button className="scrim" aria-label="关闭调度台" onClick={() => setRailOpen(false)} />
      )}
      <Sidebar
        open={sidebarOpen}
        agents={chat.agents}
        status={chat.status}
        processing={chat.processing}
        mode={chat.mode}
        onClose={() => setSidebarOpen(false)}
        onReconnect={chat.reconnect}
      />
      <ChatWindow
        messages={chat.messages}
        agents={chat.agents}
        sessionId={chat.sessionId}
        permission={chat.permission}
        status={chat.status}
        processing={chat.processing}
        railOpen={railOpen}
        onSend={chat.sendMessage}
        onPermission={chat.respondPermission}
        onStop={chat.stop}
        onOpenSidebar={() => setSidebarOpen(true)}
        onToggleRail={() => setRailOpen(v => !v)}
      />
      <DispatchRail
        open={railOpen}
        agents={chat.agents}
        activities={chat.activities}
        processing={chat.processing}
        onClose={() => setRailOpen(false)}
      />
    </div>
  );
}
