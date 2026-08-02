import { IconBrain, IconChartBar, IconFileText } from '@tabler/icons-react';

interface EmptyStateProps {
  onPick: (prompt: string) => void;
}

const SUGGESTIONS = [
  {
    icon: IconBrain,
    title: '梳理项目架构',
    desc: '让研发 Agent 检索代码并给出模块地图',
    prompt: '帮我梳理这个项目的整体架构，包括核心模块、数据流和关键依赖。',
  },
  {
    icon: IconChartBar,
    title: '分析数据指标',
    desc: '让数据 Agent 汇总口径并生成趋势结论',
    prompt: '请分析本周的核心数据指标，找出明显变化并给出原因推断。',
  },
  {
    icon: IconFileText,
    title: '沉淀技术方案',
    desc: '让知识 Agent 检索资料并整理成文档',
    prompt: '基于现有资料，帮我写一份可落地的技术方案，包含背景、目标、步骤和风险。',
  },
];

export default function EmptyState({ onPick }: EmptyStateProps) {
  return (
    <div className="empty-state">
      <div className="empty-brand">
        <span className="brand-mark brand-mark--large" aria-hidden="true">S</span>
        <span className="empty-brand-dot" aria-hidden="true" />
      </div>
      <h1 className="empty-title">一个窗口，调度所有 Agent</h1>
      <p className="empty-sub">
        向主脑描述任务，它会自动拆解意图，派发给对应的业务 Agent，再汇总结果返回给你。
      </p>
      <div className="suggestion-list">
        {SUGGESTIONS.map(item => {
          const Icon = item.icon;
          return (
            <button className="suggestion" key={item.title} onClick={() => onPick(item.prompt)}>
              <span className="suggestion-icon"><Icon size={17} stroke={1.6} /></span>
              <span className="suggestion-text">
                <span className="suggestion-title">{item.title}</span>
                <span className="suggestion-desc">{item.desc}</span>
              </span>
            </button>
          );
        })}
      </div>
      <div className="empty-foot">演示模式 · 无需模型密钥即可体验完整调度流</div>
    </div>
  );
}
