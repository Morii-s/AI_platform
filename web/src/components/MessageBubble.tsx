import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import rehypeHighlight from 'rehype-highlight';
import { IconAlertTriangle, IconBrain, IconCode, IconChartBar, IconBook2 } from '@tabler/icons-react';
import type { ChatMessage } from '../types';

function agentIcon(agentId?: string) {
  if (agentId === 'dev-agent') return IconCode;
  if (agentId === 'data-agent') return IconChartBar;
  if (agentId === 'wiki-agent') return IconBook2;
  return IconBrain;
}

function formatTime(at: number) {
  const d = new Date(at);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:${String(d.getSeconds()).padStart(2, '0')}`;
}

export default function MessageBubble({ message }: { message: ChatMessage }) {
  if (message.role === 'error') {
    return (
      <div className="message-row">
        <div className="bubble bubble--error">
          <div className="bubble-error-head">
            <IconAlertTriangle size={15} stroke={1.75} />
            <span>运行异常</span>
          </div>
          <p>{message.content}</p>
        </div>
      </div>
    );
  }

  if (message.role === 'user') {
    return (
      <div className="message-row message-row--user">
        <div className="bubble bubble--user">
          <p>{message.content}</p>
          <span className="bubble-time">{formatTime(message.at)}</span>
        </div>
      </div>
    );
  }

  const Icon = agentIcon(message.agentId);
  const streaming = message.status === 'streaming';

  return (
    <div className="message-row message-row--assistant">
      <div className="bubble bubble--assistant">
        <div className="bubble-head">
          <span className="bubble-agent-icon"><Icon size={14} stroke={1.75} /></span>
          <span className="bubble-agent-name">{message.agentName ?? '主脑 Agent'}</span>
          <span className={`bubble-state${streaming ? ' is-streaming' : ''}`}>{streaming ? '正在生成' : '已完成'}</span>
          <span className="bubble-time">{formatTime(message.at)}</span>
        </div>
        {streaming ? (
          <div className="stream-text">
            <p>{message.content}<span className="caret" aria-hidden="true" /></p>
          </div>
        ) : (
          <div className="markdown-body">
            <ReactMarkdown remarkPlugins={[remarkGfm]} rehypePlugins={[rehypeHighlight]}>
              {message.content}
            </ReactMarkdown>
          </div>
        )}
      </div>
    </div>
  );
}
