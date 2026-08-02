import type { ModelSettings } from './modelSettings.js';

export type AgentRole = 'brain' | 'business';
export type AgentStatus = 'idle' | 'working' | 'done' | 'error';

export interface AgentSnapshot {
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

export interface SessionInfo {
  sessionId: string;
  createdAt: number;
  active: boolean;
}

export interface TaskInfo {
  taskId: string;
  type: string;
  command: string;
  status: string;
  agentType?: string;
  foreground?: boolean;
  startTime: number;
  endTime?: number;
}

export interface MCPServerInput {
  name: string;
  transport: 'stdio' | 'sse' | 'http';
  command?: string;
  args?: string[];
  env?: Record<string, string>;
  url?: string;
  headers?: Record<string, string>;
  scope?: 'local' | 'project' | 'user' | 'plugin';
  useTools?: string[] | null;
  description?: string;
}

export interface AgentConfigInput {
  name: string;
  description: string;
  tools: string[] | '*';
  model: string;
  prompt: string;
  locate: 'project' | 'user';
}

export type ServerEvent =
  | { type: 'ready'; sessionId: string; agents: AgentSnapshot[] }
  | { type: 'message:start'; messageId: string; agentId: string; agentName: string }
  | { type: 'message:chunk'; messageId: string; delta: string; agentId?: string; agentName?: string }
  | { type: 'message:complete'; messageId: string; content: string; agentId: string; agentName: string }
  | { type: 'agent:update'; agent: AgentSnapshot }
  | { type: 'state'; state: 'idle' | 'processing' }
  | {
      type: 'permission:request';
      requestId: string;
      toolName: string;
      title: string;
      content: string;
      options: Record<string, string>;
    }
  | { type: 'activity'; id: string; kind: string; text: string; agentId?: string; agentName?: string; at: number }
  | { type: 'error'; message: string };

export type ClientEvent =
  | { type: 'message'; content: string }
  | { type: 'permission'; requestId: string; selected: string }
  | { type: 'stop' }
  | { type: 'ping' };

export interface SessionAdapter {
  readonly sessionId: string;
  readonly mode: 'demo' | 'core';
  attach(send: (event: ServerEvent) => void): () => void;
  createSession(sessionId?: string): Promise<SessionInfo>;
  setActiveSession(sessionId: string): boolean;
  closeSession(sessionId: string): boolean;
  listSessions(): SessionInfo[];
  getTasks(): TaskInfo[];
  stopTask(taskId: string): boolean;
  sendMessage(content: string): void;
  respondPermission(requestId: string, selected: string): void;
  stop(): void;
  dispose(): void;
  getAgents(): AgentSnapshot[];
  configureModel?(settings: ModelSettings): Promise<void>;
  getPermissionLevel?(): string;
  setPermissionLevel?(level: string): void;
  getMCPServers?(): Promise<any[]>;
  addMCPServer?(config: MCPServerInput): Promise<void>;
  removeMCPServer?(name: string): Promise<void>;
  updateMCPUseTools?(name: string, toolNames: string[]): Promise<void>;
  getAgentConfigs?(): Promise<any[]>;
  addAgentConfig?(config: AgentConfigInput): Promise<void>;
  removeAgentConfig?(name: string): Promise<void>;
}
