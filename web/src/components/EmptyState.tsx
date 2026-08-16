import { IconArrowUpRight, IconBrain, IconChartBar, IconFileText } from '@tabler/icons-react';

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
      <div className="empty-stage">
        <div className="empty-copy">
          <div className="empty-index">WORKSPACE // 01</div>
          <h1 className="empty-title">把复杂目标<br /><em>交给系统。</em></h1>
          <p className="empty-sub">从一句指令开始。主脑会拆解目标、调度执行单元，并将过程保留在当前会话。</p>
        </div>
        <div className="system-schematic" aria-hidden="true">
          <span className="schematic-kicker">ORCHESTRATION MAP</span>
          <span className="schematic-label schematic-label--north">INPUT</span>
          <span className="schematic-label schematic-label--east">OUTPUT</span>
          <div className="schematic-core"><span>J</span><i /></div>
          <div className="schematic-path schematic-path--one" />
          <div className="schematic-path schematic-path--two" />
          <div className="schematic-node schematic-node--one">01</div>
          <div className="schematic-node schematic-node--two">02</div>
          <div className="schematic-node schematic-node--three">03</div>
          <span className="schematic-foot">3 UNITS / READY</span>
        </div>
      </div>
      <div className="command-list-head">
        <span>推荐路由</span>
        <span>SELECT A STARTING POINT</span>
      </div>
      <div className="suggestion-list">
        {SUGGESTIONS.map((item, index) => {
          const Icon = item.icon;
          return (
            <button className="suggestion" key={item.title} onClick={() => onPick(item.prompt)}>
              <span className="suggestion-index">0{index + 1}</span>
              <span className="suggestion-icon"><Icon size={17} stroke={1.6} /></span>
              <span className="suggestion-text">
                <span className="suggestion-title">{item.title}</span>
                <span className="suggestion-desc">{item.desc}</span>
              </span>
              <IconArrowUpRight className="suggestion-arrow" size={16} stroke={1.7} />
            </button>
          );
        })}
      </div>
      <div className="empty-foot"><span className="live-mark" aria-hidden="true" />本地工作区已就绪。也可以直接在下方输入任务。</div>
    </div>
  );
}
