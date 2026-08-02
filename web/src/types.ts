export type AgentRole = 'brain' | 'business';
export type AgentStatus = 'idle' | 'working' | 'done' | 'error';

export interface AgentState {
  id: string;
  name: string;
  label: string;
  role: AgentRole;
  status: AgentStatus;
  title?: string;
  detail?: string;
  startedAt?: number;
  finishedAt?: number;
  result?: string;
}

export type MessageRole = 'user' | 'assistant' | 'error';
export type MessageStatus = 'streaming' | 'complete';

export interface ChatMessage {
  id: string;
  role: MessageRole;
  content: string;
  agentId?: string;
  agentName?: string;
  status: MessageStatus;
  at: number;
}

export type ActivityKind = 'brain' | 'dispatch' | 'agent' | 'tool' | 'permission' | 'message';

export interface Activity {
  id: string;
  kind: ActivityKind;
  text: string;
  agentId?: string;
  agentName?: string;
  at: number;
}

export interface PermissionRequest {
  requestId: string;
  toolName: string;
  title: string;
  content: string;
  options: Record<string, string>;
}

export interface SessionInfo {
  sessionId: string;
  createdAt: number;
  active: boolean;
}

export type ConnectionStatus = 'connecting' | 'connected' | 'disconnected';

export type ServerEvent =
  | { type: 'ready'; sessionId: string; agents: AgentState[] }
  | { type: 'message:start'; messageId: string; agentId: string; agentName: string }
  | { type: 'message:chunk'; messageId: string; delta: string; agentId?: string; agentName?: string }
  | { type: 'message:complete'; messageId: string; content: string; agentId: string; agentName: string }
  | { type: 'agent:update'; agent: AgentState }
  | { type: 'state'; state: 'idle' | 'processing' }
  | {
      type: 'permission:request';
      requestId: string;
      toolName: string;
      title: string;
      content: string;
      options: Record<string, string>;
    }
  | { type: 'activity'; id: string; kind: ActivityKind; text: string; agentId?: string; agentName?: string; at: number }
  | { type: 'error'; message: string };

export type ClientEvent =
  | { type: 'message'; content: string }
  | { type: 'permission'; requestId: string; selected: string }
  | { type: 'stop' }
  | { type: 'ping' };
