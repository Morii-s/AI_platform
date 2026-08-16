import {
  IconBrain,
  IconCheck,
  IconGitBranch,
  IconRefresh,
  IconRotateClockwise,
  IconSparkles,
  IconX,
} from '@tabler/icons-react';
import { useEvolution, type EvolutionProposal } from '../hooks/useEvolution';

function formatTime(value: number) {
  if (!value) return '--:--';
  const date = new Date(value);
  return String(date.getHours()).padStart(2, '0') + ':' + String(date.getMinutes()).padStart(2, '0');
}

function targetLabel(target: EvolutionProposal['target']) {
  if (target === 'main-brain.prompt') return '主脑 Prompt';
  if (target === 'memory.note') return '记忆';
  return 'Workflow';
}

function statusLabel(status: EvolutionProposal['status']) {
  if (status === 'applied') return '已应用';
  if (status === 'rejected') return '已拒绝';
  return '待审核';
}

export default function EvolutionPanel() {
  const evolution = useEvolution();
  const pending = evolution.proposals.filter(item => item.status === 'pending');
  const latest = evolution.reflections[0];
  const promptLines = evolution.prompt.split('\n').filter(Boolean).length;
  const memoryLines = evolution.memory.split('\n').filter(line => line.trim().startsWith('- ')).length;

  return (
    <div className={`evolution-panel${pending.length ? ' has-pending' : ''}`}>
      <div className="evo-head">
        <div>
          <div className="evo-kicker">Evolution ledger</div>
          <div className="evo-title">进化审阅</div>
        </div>
        <button className="icon-btn" onClick={evolution.reload} aria-label="刷新进化信息" title="刷新进化信息" disabled={evolution.loading}>
          <IconRefresh size={15} stroke={1.7} />
        </button>
      </div>

      <div className="evo-metrics">
        <div className="evo-metric">
          <span>{pending.length}</span>
          <label>待审核</label>
        </div>
        <div className="evo-metric">
          <span>{promptLines}</span>
          <label>Prompt 行</label>
        </div>
        <div className="evo-metric">
          <span>{memoryLines}</span>
          <label>记忆</label>
        </div>
      </div>

      <div className="evo-actions">
        <button className="btn btn--send" onClick={evolution.run} disabled={evolution.running}>
          <IconSparkles size={15} stroke={1.75} />
          {evolution.running ? '反思中' : '运行反思'}
        </button>
        <button className="btn btn--ghost" onClick={evolution.rollback} disabled={!evolution.versions.length}>
          <IconRotateClockwise size={15} stroke={1.75} />
          回滚
        </button>
      </div>

      {evolution.message && <div className="evo-message">{evolution.message}</div>}
      <p className="evo-notice">Prompt 变更会在下一次主脑初始化时生效。</p>

      <div className="evo-reflection">
        <div className="evo-mini-head">
          <IconBrain size={14} stroke={1.7} />
          最近反思
          {latest && <span>{formatTime(latest.at)}</span>}
        </div>
        {latest ? (
          <>
            <p>{latest.summary}</p>
            <div className="evo-observations">
              {latest.observations.slice(0, 3).map(item => <span key={item}>{item}</span>)}
            </div>
          </>
        ) : (
          <p>还没有反思记录。运行一次反思后，主脑会基于事件日志生成提案。</p>
        )}
      </div>

      <div className="evo-proposals">
        <div className="evo-mini-head">
          <IconGitBranch size={14} stroke={1.7} />
          进化提案
        </div>
        {evolution.proposals.length === 0 ? (
          <div className="evo-empty">暂无提案</div>
        ) : (
          evolution.proposals.slice(0, 5).map(proposal => (
            <div className={'evo-proposal evo-proposal--' + proposal.status} key={proposal.id}>
              <div className="evo-proposal-top">
                <span>{targetLabel(proposal.target)}</span>
                <span className={'evo-risk evo-risk--' + proposal.risk}>{proposal.risk}</span>
              </div>
              <div className="evo-proposal-title">{proposal.title}</div>
              <div className="evo-proposal-body">{proposal.rationale}</div>
              <pre className="evo-patch">{proposal.patch.append}</pre>
              <div className="evo-proposal-foot">
                <span>{statusLabel(proposal.status)} · {formatTime(proposal.at)}</span>
                {proposal.status === 'pending' && (
                  <div className="evo-proposal-actions">
                    <button className="mini-btn" onClick={() => evolution.reject(proposal.id)} aria-label="拒绝提案" title="拒绝提案" disabled={evolution.actingId === proposal.id}>
                      <IconX size={13} stroke={1.9} />
                    </button>
                    <button className="mini-btn mini-btn--accent" onClick={() => evolution.apply(proposal.id)} aria-label="应用提案" title="应用提案" disabled={evolution.actingId === proposal.id}>
                      <IconCheck size={13} stroke={1.9} />
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
