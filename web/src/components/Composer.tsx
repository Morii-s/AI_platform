import { FormEvent, KeyboardEvent, useRef, useState } from 'react';
import { IconArrowUp, IconPaperclip, IconSquareFilled, IconInfoCircle } from '@tabler/icons-react';

interface ComposerProps {
  processing: boolean;
  disabled: boolean;
  onSend: (content: string) => void;
  onStop: () => void;
}

export default function Composer({ processing, disabled, onSend, onStop }: ComposerProps) {
  const [value, setValue] = useState('');
  const [attachHint, setAttachHint] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const resize = () => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  };

  const submit = () => {
    const text = value.trim();
    if (!text || disabled || processing) return;
    onSend(text);
    setValue('');
    setAttachHint(false);
    requestAnimationFrame(() => {
      if (textareaRef.current) {
        textareaRef.current.style.height = 'auto';
        textareaRef.current.focus();
      }
    });
  };

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      submit();
    }
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    submit();
  };

  const canSend = value.trim().length > 0 && !disabled && !processing;

  return (
    <form className="composer" onSubmit={onSubmit}>
      <div className="composer-box">
        <textarea
          ref={textareaRef}
          className="composer-input"
          placeholder="向主脑描述任务，例如：帮我分析这个项目的架构"
          value={value}
          rows={1}
          onChange={e => { setValue(e.target.value); resize(); }}
          onKeyDown={onKeyDown}
          disabled={disabled}
          aria-label="消息输入"
        />
        {attachHint && (
          <div className="attach-hint">
            <IconInfoCircle size={14} stroke={1.75} />
            附件能力将在下一阶段接入
          </div>
        )}
        <div className="composer-bar">
          <div className="composer-left">
            <button
              type="button"
              className={`icon-btn${attachHint ? ' is-active' : ''}`}
              onClick={() => setAttachHint(v => !v)}
              aria-label="添加附件"
              title="添加附件"
            >
              <IconPaperclip size={17} stroke={1.75} />
            </button>
            <span className="composer-hint">Enter 发送 · Shift+Enter 换行</span>
          </div>
          {processing ? (
            <button type="button" className="btn btn--stop" onClick={onStop} aria-label="停止生成">
              <IconSquareFilled size={14} />
              停止
            </button>
          ) : (
            <button type="submit" className="btn btn--send" disabled={!canSend} aria-label="发送">
              <IconArrowUp size={16} stroke={2} />
              发送
            </button>
          )}
        </div>
      </div>
    </form>
  );
}
