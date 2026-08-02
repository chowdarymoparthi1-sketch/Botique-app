import { ReactNode } from 'react';

export default function PageHeader({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
}) {
  return (
    <div className="bg-dark-bg border-b border-dark-border px-5 pt-6 pb-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-white tracking-tight">{title}</h1>
          {subtitle && <p className="text-dark-muted text-sm mt-0.5">{subtitle}</p>}
        </div>
        {action}
      </div>
    </div>
  );
}
