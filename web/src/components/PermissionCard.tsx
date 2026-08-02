import { IconShieldCheck, IconShieldX } from '@tabler/icons-react';
import type { PermissionRequest } from '../types';

interface PermissionCardProps {
  permission: PermissionRequest;
  onRespond: (selected: string) => void;
}

export default function PermissionCard({ permission, onRespond }: PermissionCardProps) {
  const entries = Object.entries(permission.options);

  return (
    <div className="permission-card" role="alertdialog" aria-label={permission.title}>
      <div className="permission-head">
        <span className="permission-icon"><IconShieldCheck size={17} stroke={1.75} /></span>
        <div>
          <div className="permission-title">{permission.title}</div>
          <div className="permission-tool">工具 <code>{permission.toolName}</code></div>
        </div>
      </div>
      <p className="permission-content">{permission.content}</p>
      <div className="permission-actions">
        {entries.map(([key, label]) => {
          const isRefuse = key === 'refuse';
          const isPrimary = key === 'agree' || (key === 'allow' && !permission.options.agree);
          const className = isRefuse ? 'btn btn--danger-ghost' : isPrimary ? 'btn btn--primary' : 'btn btn--ghost';
          const Icon = isRefuse ? IconShieldX : IconShieldCheck;
          return (
            <button className={className} onClick={() => onRespond(key)} key={key}>
              <Icon size={15} stroke={1.75} />
              {label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
