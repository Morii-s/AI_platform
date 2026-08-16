import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { EvolutionLogEvent, EvolutionProposal, EvolutionReflection } from './types.js';

export function getRuntimeRoot(): string {
  const moduleDir = path.dirname(fileURLToPath(import.meta.url));
  return path.resolve(process.env.JARVIS_RUNTIME_DIR || path.join(moduleDir, '../../runtime'));
}

async function ensureParent(filePath: string): Promise<void> {
  await fs.mkdir(path.dirname(filePath), { recursive: true });
}

async function appendJsonl(filePath: string, value: unknown): Promise<void> {
  await ensureParent(filePath);
  await fs.appendFile(filePath, JSON.stringify(value) + '\n', 'utf8');
}

async function readJsonl<T>(filePath: string): Promise<T[]> {
  try {
    const raw = await fs.readFile(filePath, 'utf8');
    return raw
      .split(/\r?\n/)
      .map(line => line.trim())
      .filter(Boolean)
      .map(line => {
        try {
          return JSON.parse(line) as T;
        } catch {
          return null;
        }
      })
      .filter((value): value is T => value !== null);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return [];
    throw error;
  }
}

async function writeJsonl(filePath: string, values: unknown[]): Promise<void> {
  await ensureParent(filePath);
  const content = values.map(value => JSON.stringify(value)).join('\n') + (values.length ? '\n' : '');
  const tempPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  await fs.writeFile(tempPath, content, 'utf8');
  await fs.rename(tempPath, filePath);
}

export class EventStore {
  private readonly eventsFile: string;
  private readonly reflectionsFile: string;
  private readonly proposalsFile: string;
  private writeQueue: Promise<void> = Promise.resolve();

  constructor(private readonly root = getRuntimeRoot()) {
    this.eventsFile = path.join(root, 'evolution', 'events.jsonl');
    this.reflectionsFile = path.join(root, 'evolution', 'reflections.jsonl');
    this.proposalsFile = path.join(root, 'evolution', 'proposals.jsonl');
  }

  async appendEvent(event: EvolutionLogEvent): Promise<void> {
    await this.enqueue(() => appendJsonl(this.eventsFile, event));
  }

  async listEvents(limit = 300): Promise<EvolutionLogEvent[]> {
    const events = await readJsonl<EvolutionLogEvent>(this.eventsFile);
    return events.slice(Math.max(0, events.length - limit));
  }

  async appendReflection(reflection: EvolutionReflection): Promise<void> {
    await this.enqueue(() => appendJsonl(this.reflectionsFile, reflection));
  }

  async listReflections(limit = 20): Promise<EvolutionReflection[]> {
    const reflections = await readJsonl<EvolutionReflection>(this.reflectionsFile);
    return reflections.slice(Math.max(0, reflections.length - limit));
  }

  async appendProposals(proposals: EvolutionProposal[]): Promise<void> {
    await this.enqueue(async () => {
      for (const proposal of proposals) await appendJsonl(this.proposalsFile, proposal);
    });
  }

  async listProposals(limit = 50): Promise<EvolutionProposal[]> {
    const proposals = await readJsonl<EvolutionProposal>(this.proposalsFile);
    return proposals.slice(Math.max(0, proposals.length - limit));
  }

  async updateProposal(id: string, patch: Partial<EvolutionProposal>): Promise<EvolutionProposal> {
    return this.enqueue(async () => {
      const proposals = await readJsonl<EvolutionProposal>(this.proposalsFile);
      const index = proposals.findIndex(proposal => proposal.id === id);
      if (index < 0) throw new Error('进化提案不存在');
      proposals[index] = { ...proposals[index], ...patch };
      await writeJsonl(this.proposalsFile, proposals);
      return proposals[index];
    });
  }

  private enqueue<T>(operation: () => Promise<T>): Promise<T> {
    const result = this.writeQueue.then(operation, operation);
    this.writeQueue = result.then(() => undefined, () => undefined);
    return result;
  }
}
