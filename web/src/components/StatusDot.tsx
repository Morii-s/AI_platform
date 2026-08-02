import type { AgentStatus } from '../types';

export function StatusDot({ status, pulse }: { status: AgentStatus; pulse?: boolean }) {
  return <span className={`status-dot status-dot--${status}${pulse ? ' is-pulsing' : ''}`} aria-hidden="true" />;
}
