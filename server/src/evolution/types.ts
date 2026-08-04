export type EvolutionEventSource = 'client' | 'server';

export interface EvolutionLogEvent {
  id: string;
  at: number;
  sessionId: string;
  source: EvolutionEventSource;
  type: string;
  payload: unknown;
}

export type EvolutionProposalTarget = 'main-brain.prompt' | 'memory.note' | 'workflow.hint';
export type EvolutionProposalStatus = 'pending' | 'applied' | 'rejected';
export type EvolutionRisk = 'low' | 'medium' | 'high';

export interface EvolutionProposal {
  id: string;
  at: number;
  target: EvolutionProposalTarget;
  type: 'prompt_patch' | 'memory_note' | 'workflow_hint';
  title: string;
  risk: EvolutionRisk;
  rationale: string;
  patch: {
    append: string;
  };
  status: EvolutionProposalStatus;
  appliedAt?: number;
  rejectedAt?: number;
}

export interface EvolutionReflection {
  id: string;
  at: number;
  sessionId: string;
  summary: string;
  observations: string[];
  proposalIds: string[];
}

export interface EvolutionSummary {
  prompt: string;
  memory: string;
  workflowHints: string;
  reflections: EvolutionReflection[];
  proposals: EvolutionProposal[];
  versions: string[];
}
