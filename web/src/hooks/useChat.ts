import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  Activity,
  AgentState,
  ChatMessage,
  ClientEvent,
  ConnectionStatus,
  PermissionRequest,
  ServerEvent,
} from '../types';

const INITIAL_AGENTS: AgentState[] = [
  { id: 'main-brain', name: 'main-brain', label: '主脑 Agent', role: 'brain', status: 'idle' },
  { id: 'dev-agent', name: 'dev-agent', label: '研发 Agent', role: 'business', status: 'idle' },
  { id: 'data-agent', name: 'data-agent', label: '数据 Agent', role: 'business', status: 'idle' },
  { id: 'wiki-agent', name: 'wiki-agent', label: '知识 Agent', role: 'business', status: 'idle' },
];

export function useChat() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [agents, setAgents] = useState<AgentState[]>(INITIAL_AGENTS);
  const [activities, setActivities] = useState<Activity[]>([]);
  const [permission, setPermission] = useState<PermissionRequest | null>(null);
  const [status, setStatus] = useState<ConnectionStatus>('connecting');
  const [processing, setProcessing] = useState(false);
  const [mode, setMode] = useState<'demo' | 'core' | 'unknown'>('unknown');
  const [sessionId, setSessionId] = useState('session-001');
  const wsRef = useRef<WebSocket | null>(null);
  const messagesRef = useRef<ChatMessage[]>([]);
  const agentsRef = useRef<AgentState[]>(INITIAL_AGENTS);
  const sessionIdRef = useRef('session-001');

  messagesRef.current = messages;
  agentsRef.current = agents;

  useEffect(() => {
    if (!sessionId) return;
    try {
      localStorage.setItem(`sema-chat:${sessionId}`, JSON.stringify(messages));
    } catch {
      // 浏览器存储不可用时忽略
    }
  }, [messages, sessionId]);

  const send = useCallback((event: ClientEvent) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(event));
    }
  }, []);

  const appendActivity = useCallback((activity: Activity) => {
    setActivities(prev => [activity, ...prev].slice(0, 80));
  }, []);

  const applyAgent = useCallback((agent: AgentState) => {
    setAgents(prev => {
      const next = prev.map(a => (a.id === agent.id ? { ...a, ...agent } : a));
      return next.some(a => a.id === agent.id) ? next : [...next, agent];
    });
  }, []);

  const patchMessage = useCallback((id: string, patch: (m: ChatMessage) => ChatMessage) => {
    setMessages(prev => prev.map(m => (m.id === id ? patch(m) : m)));
  }, []);

  const ensureAssistant = useCallback((id: string, agentId: string, agentName: string): void => {
    if (!messagesRef.current.some(m => m.id === id)) {
      const message: ChatMessage = {
        id,
        role: 'assistant',
        content: '',
        agentId,
        agentName,
        status: 'streaming',
        at: Date.now(),
      };
      setMessages(prev => [...prev, message]);
    }
  }, []);

  const handleEvent = useCallback((raw: string) => {
    let event: ServerEvent;
    try {
      event = JSON.parse(raw) as ServerEvent;
    } catch {
      return;
    }

    switch (event.type) {
      case 'ready':
        setStatus('connected');
        if (event.agents.length) {
          setAgents(event.agents);
        }
        if (sessionIdRef.current !== event.sessionId) {
          sessionIdRef.current = event.sessionId;
          setSessionId(event.sessionId);
          try {
            const cached = localStorage.getItem(`sema-chat:${event.sessionId}`);
            setMessages(cached ? JSON.parse(cached) as ChatMessage[] : []);
          } catch {
            setMessages([]);
          }
          setActivities([]);
          setPermission(null);
          setProcessing(false);
        }
        break;
      case 'state':
        setProcessing(event.state === 'processing');
        break;
      case 'message:start':
        ensureAssistant(event.messageId, event.agentId, event.agentName);
        break;
      case 'message:chunk':
        ensureAssistant(event.messageId, event.agentId ?? 'main-brain', event.agentName ?? '主脑 Agent');
        patchMessage(event.messageId, m => ({ ...m, content: m.content + event.delta }));
        break;
      case 'message:complete':
        if (!event.content?.trim()) return;
        ensureAssistant(event.messageId, event.agentId, event.agentName);
        patchMessage(event.messageId, m => ({
          ...m,
          content: event.content || m.content,
          status: 'complete',
          agentId: event.agentId,
          agentName: event.agentName,
        }));
        break;
      case 'agent:update':
        applyAgent(event.agent);
        break;
      case 'permission:request':
        setPermission({
          requestId: event.requestId,
          toolName: event.toolName,
          title: event.title,
          content: event.content,
          options: event.options,
        });
        break;
      case 'activity':
        appendActivity({
          id: event.id,
          kind: event.kind,
          text: event.text,
          agentId: event.agentId,
          agentName: event.agentName,
          at: event.at,
        });
        break;
      case 'error':
        setMessages(prev => [
          ...prev,
          { id: `error-${Date.now()}`, role: 'error', content: event.message, status: 'complete', at: Date.now() },
        ]);
        setProcessing(false);
        break;
    }
  }, [appendActivity, applyAgent, ensureAssistant, patchMessage]);

  useEffect(() => {
    const protocol = window.location.protocol === 'https:' ? 'wss' : 'ws';
    const ws = new WebSocket(`${protocol}://${window.location.host}/ws`);
    wsRef.current = ws;

    ws.onopen = () => {
      setStatus('connected');
      send({ type: 'ping' });
    };
    ws.onmessage = e => handleEvent(String(e.data));
    ws.onclose = () => setStatus('disconnected');
    ws.onerror = () => setStatus('disconnected');

    return () => {
      ws.close();
      wsRef.current = null;
    };
  }, [handleEvent, send]);

  useEffect(() => {
    fetch('/api/health')
      .then(r => r.json() as Promise<{ mode: 'demo' | 'core' }>)
      .then(d => setMode(d.mode))
      .catch(() => setMode('unknown'));
  }, []);

  const sendMessage = useCallback((content: string) => {
    const text = content.trim();
    if (!text || processing) return;
    const userMessage: ChatMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      content: text,
      status: 'complete',
      at: Date.now(),
    };
    setMessages(prev => [...prev, userMessage]);
    setProcessing(true);
    appendActivity({
      id: `input-${Date.now()}`,
      kind: 'message',
      text: '收到用户指令，主脑开始解析',
      at: Date.now(),
    });
    send({ type: 'message', content: text });
  }, [appendActivity, processing, send]);

  const respondPermission = useCallback((selected: string) => {
    if (!permission) return;
    send({ type: 'permission', requestId: permission.requestId, selected });
    setPermission(null);
  }, [permission, send]);

  const stop = useCallback(() => {
    send({ type: 'stop' });
    setProcessing(false);
  }, [send]);

  const reconnect = useCallback(() => {
    window.location.reload();
  }, []);

  return {
    messages,
    sessionId,
    agents,
    activities,
    permission,
    status,
    processing,
    mode,
    sendMessage,
    respondPermission,
    stop,
    reconnect,
  };
}
