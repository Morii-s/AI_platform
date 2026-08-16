import { useEffect, useState } from 'react';
import {
  IconBrain,
  IconChartBar,
  IconCode,
  IconBook2,
  IconGitBranch,
  IconMessage,
  IconPlayerStop,
  IconRobot,
  IconShieldCheck,
  IconTool,
  IconX,
} from '@tabler/icons-react';
import type { Activity, ActivityKind, AgentState } from '../types';
import { StatusDot } from './StatusDot';
import { useTasks } from '../hooks/useTasks';
import { useDag } from '../hooks/useDag';
import EvolutionPanel from './EvolutionPanel';

interface DispatchRailProps {
  open: boolean;
  agents: AgentState[];
  activities: Activity[];
  processing: boolean;
  onClose: () => void;
}

const ACTIVITY_ICONS: Record<ActivityKind, typeof IconRobot> = {
  brain: IconBrain,
  dispatch: IconGitBranch,
  agent: IconRobot,
  tool: IconTool,
  permission: IconShieldCheck,
  message: IconMessage,
};

function agentIcon(id: string) {
  if (id === 'dev-agent') return IconCode;
  if (id === 'data-agent') return IconChartBar;
  if (id === 'wiki-agent') return IconBook2;
  return IconBrain;
}

function formatClock(at: number) {
  const d = new Date(at);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:${String(d.getSeconds()).padStart(2, '0')}`;
}

function elapsed(from: number) {
  const s = Math.max(0, Math.round((Date.now() - from) / 1000));
  return `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, '0')}s`;
}

export default function DispatchRail({ open, agents, activities, processing, onClose }: DispatchRailProps) {
  const [tick, setTick] = useState(Date.now());
  const tasks = useTasks();
  const dag = useDag();

  useEffect(() => {
    if (!processing) return;
    const timer = setInterval(() => setTick(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [processing]);

  const brain = agents.find(a => a.id === 'main-brain');
  const business = agents.filter(a => a.role === 'business');

  return (
    <aside className={`dispatch-rail${open ? ' is-open' : ''}`} aria-label="调度台">
      <div className="rail-head">
        <div>
          <div className="rail-title">运行监察</div>
          <div className="rail-sub">
            <span className={`rail-state${processing ? ' is-active' : ''}`}>{processing ? '处理中' : '空闲'}</span>
            <span>实时执行流</span>
          </div>
        </div>
        <button className="icon-btn" onClick={onClose} aria-label="关闭调度台">
          <IconX size={18} stroke={1.75} />
        </button>
      </div>

      <div className="rail-scroll">
        <div className="rail-section rail-section--evolution">
          <EvolutionPanel />
        </div>

        <div className="rail-section">
          <div className="rail-label">主脑</div>
          <div className="brain-node">
            <span className={`brain-icon${brain?.status === 'working' ? ' is-working' : ''}`}>
              <IconBrain size={19} stroke={1.6} />
            </span>
            <div className="brain-main">
              <div className="brain-name-row">
                <span className="brain-name">{brain?.label ?? '主脑 Agent'}</span>
                <StatusDot status={brain?.status ?? 'idle'} pulse={brain?.status === 'working'} />
              </div>
              <div className="brain-detail">{brain?.status === 'working' ? (brain.title ?? '执行中') : brain?.status === 'done' ? '本轮任务已完成' : '等待用户指令'}</div>
            </div>
          </div>
        </div>

        <div className="rail-section">
          <div className="rail-label">业务 Agent</div>
          <div className="agent-node-list">
            {business.map(agent => {
              const Icon = agentIcon(agent.id);
              const working = agent.status === 'working';
              return (
                <div className={`agent-node agent-node--${agent.status}`} key={agent.id}>
                  <span className="agent-node-icon"><Icon size={16} stroke={1.6} /></span>
                  <div className="agent-node-main">
                    <div className="agent-node-head">
                      <span className="agent-node-name">{agent.label}</span>
                      <StatusDot status={agent.status} pulse={working} />
                    </div>
                    {working && agent.startedAt && (
                      <div className="agent-node-timer">已运行 {elapsed(agent.startedAt)}</div>
                    )}
                    <div className="agent-node-status">
                      {working ? (agent.title ?? '执行中') : agent.status === 'done' ? (agent.result ?? '已完成') : agent.status === 'error' ? '执行异常' : '就绪'}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="rail-section">
          <div className="rail-label">后台任务</div>
          {tasks.tasks.length === 0 ? (
            <div className="activity-empty">{tasks.error || '暂无后台任务'}</div>
          ) : (
            <div className="task-list">
              {tasks.tasks.map(task => (
                <div className={`task-row task-row--${task.status}`} key={task.taskId}>
                  <div className="task-main">
                    <div className="task-title">{task.command}</div>
                    <div className="task-meta">
                      {task.type} · {task.status}
                      {task.agentType ? ` · ${task.agentType}` : ''}
                    </div>
                  </div>
                  {task.status === 'running' && (
                    <button
                      className="icon-btn"
                      onClick={() => tasks.stopTask(task.taskId)}
                      aria-label="停止任务"
                      title="停止任务"
                    >
                      <IconPlayerStop size={14} stroke={1.75} />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rail-section">
          <div className="rail-label">DAG 任务</div>
          {dag.runs.length === 0 ? (
            <div className="activity-empty">{dag.error || '暂无 DAG 任务'}</div>
          ) : (
            <div className="dag-list">
              {dag.runs.slice(-5).reverse().map(run => (
                <div className={`dag-run dag-run--${run.status}`} key={run.id}>
                  <div className="dag-main">
                    <div className="dag-goal">{run.goal}</div>
                    <div className="dag-meta">
                      {run.status} · {run.tasks.filter(t => t.status === 'done').length}/{run.tasks.length} 完成
                    </div>
                  </div>
                  {run.status === 'running' && (
                    <button className="icon-btn" onClick={() => dag.stopRun(run.id)} aria-label="停止 DAG" title="停止 DAG">
                      <IconPlayerStop size={14} stroke={1.75} />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rail-section rail-section--activity">
          <div className="rail-label">活动流</div>
          {activities.length === 0 ? (
            <div className="activity-empty">Agent 的执行事件会实时显示在这里</div>
          ) : (
            <div className="activity-list">
              {activities.map(activity => {
                const Icon = ACTIVITY_ICONS[activity.kind] ?? IconRobot;
                return (
                  <div className="activity-row" key={activity.id}>
                    <span className={`activity-icon activity-icon--${activity.kind}`}><Icon size={14} stroke={1.75} /></span>
                    <div className="activity-main">
                      <div className="activity-text">{activity.text}</div>
                      <div className="activity-meta">
                        {activity.agentName && <span className="activity-agent">{activity.agentName}</span>}
                        <span className="activity-time">{formatClock(activity.at)}</span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <div className="rail-foot">
        <span className="rail-foot-dot" aria-hidden="true" />
        <span>sema-code-core 事件总线</span>
      </div>
    </aside>
  );
}
