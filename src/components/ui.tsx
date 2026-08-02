import { ReactNode } from 'react';
import { Loader2 } from 'lucide-react';

export function Spinner({ className = '' }: { className?: string }) {
  return <Loader2 className={`w-5 h-5 animate-spin ${className}`} />;
}

export function FullScreen({ label = 'Loading…' }: { label?: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-24">
      <div className="w-12 h-12 rounded-full border-2 border-dark-border border-t-gold animate-spin mb-4" />
      <p className="text-sm text-dark-muted">{label}</p>
    </div>
  );
}

export function EmptyState({ icon, title, subtitle }: { icon?: ReactNode; title: string; subtitle?: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-16 text-center px-6">
      {icon && <div className="text-gold/40 mb-3">{icon}</div>}
      <p className="text-white font-medium">{title}</p>
      {subtitle && <p className="text-sm text-dark-muted mt-1">{subtitle}</p>}
    </div>
  );
}

export function Card({
  children,
  className = '',
  onClick,
}: {
  children: ReactNode;
  className?: string;
  onClick?: () => void;
}) {
  return (
    <div
      onClick={onClick}
      className={`bg-dark-card rounded-2xl border border-dark-border ${onClick ? 'cursor-pointer active:scale-[0.99] transition-transform' : ''} ${className}`}
    >
      {children}
    </div>
  );
}

export function Button({
  children,
  onClick,
  variant = 'primary',
  size = 'md',
  type = 'button',
  disabled,
  className = '',
}: {
  children: ReactNode;
  onClick?: () => void;
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
  type?: 'button' | 'submit';
  disabled?: boolean;
  className?: string;
}) {
  const variants: Record<string, string> = {
    primary: 'bg-gold text-black hover:bg-gold-500 active:bg-gold-600 font-semibold',
    secondary: 'bg-dark-card2 text-white border border-dark-border hover:bg-dark-border',
    ghost: 'text-dark-muted hover:bg-dark-card2',
    danger: 'bg-red-600 text-white hover:bg-red-700 active:bg-red-800',
  };
  const sizes: Record<string, string> = {
    sm: 'px-3 py-1.5 text-sm rounded-lg',
    md: 'px-4 py-2.5 text-sm rounded-xl',
    lg: 'px-5 py-3.5 text-base rounded-xl',
  };
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={`transition-all disabled:opacity-50 disabled:cursor-not-allowed ${variants[variant]} ${sizes[size]} ${className}`}
    >
      {children}
    </button>
  );
}

export function Input({
  label,
  value,
  onChange,
  type = 'text',
  placeholder,
  required,
  className = '',
}: {
  label?: string;
  value: string;
  onChange: (v: string) => void;
  type?: string;
  placeholder?: string;
  required?: boolean;
  className?: string;
}) {
  return (
    <div className={className}>
      {label && (
        <label className="block text-sm font-medium text-dark-muted mb-1.5">
          {label} {required && <span className="text-red-400">*</span>}
        </label>
      )}
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        required={required}
        className="w-full px-4 py-3 rounded-xl border border-dark-border bg-dark-card2 focus:border-gold focus:ring-1 focus:ring-gold/30 outline-none transition-all text-sm text-white placeholder:text-dark-muted"
      />
    </div>
  );
}

export function Textarea({
  label,
  value,
  onChange,
  placeholder,
  rows = 3,
  className = '',
}: {
  label?: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  rows?: number;
  className?: string;
}) {
  return (
    <div className={className}>
      {label && <label className="block text-sm font-medium text-dark-muted mb-1.5">{label}</label>}
      <textarea
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        rows={rows}
        className="w-full px-4 py-3 rounded-xl border border-dark-border bg-dark-card2 focus:border-gold focus:ring-1 focus:ring-gold/30 outline-none transition-all text-sm text-white placeholder:text-dark-muted resize-none"
      />
    </div>
  );
}

export function Select({
  label,
  value,
  onChange,
  options,
  className = '',
}: {
  label?: string;
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
  className?: string;
}) {
  return (
    <div className={className}>
      {label && <label className="block text-sm font-medium text-dark-muted mb-1.5">{label}</label>}
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full px-4 py-3 rounded-xl border border-dark-border bg-dark-card2 focus:border-gold outline-none transition-all text-sm text-white appearance-none"
      >
        {options.map((o) => (
          <option key={o.value} value={o.value} className="bg-dark-card">
            {o.label}
          </option>
        ))}
      </select>
    </div>
  );
}

export function StatusBadge({ status }: { status: string }) {
  const map: Record<string, string> = {
    pending:     'bg-amber-500/20 text-amber-400 border border-amber-500/30',
    assigned:    'bg-blue-500/20 text-blue-400 border border-blue-500/30',
    in_progress: 'bg-indigo-500/20 text-indigo-400 border border-indigo-500/30',
    completed:   'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30',
    delivered:   'bg-gray-500/20 text-gray-400 border border-gray-500/30',
    present:     'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30',
    absent:      'bg-red-500/20 text-red-400 border border-red-500/30',
    half_day:    'bg-amber-500/20 text-amber-400 border border-amber-500/30',
    holiday:     'bg-gray-500/20 text-gray-400 border border-gray-500/30',
    accepted:    'bg-blue-500/20 text-blue-400 border border-blue-500/30',
  };
  const label = status.replace('_', ' ');
  return (
    <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium capitalize ${map[status] ?? 'bg-gray-500/20 text-gray-400'}`}>
      {label}
    </span>
  );
}

export function Modal({
  open,
  onClose,
  title,
  children,
  maxWidth = 'max-w-lg',
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  maxWidth?: string;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center">
      <div className="absolute inset-0 bg-black/70 animate-[fadeIn_0.15s_ease-out]" onClick={onClose} />
      <div className={`relative bg-dark-card w-full ${maxWidth} max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl border border-dark-border shadow-2xl animate-[slideUp_0.25s_ease-out]`}>
        <div className="sticky top-0 bg-dark-card/95 backdrop-blur px-5 py-4 border-b border-dark-border flex items-center justify-between z-10">
          <h3 className="font-semibold text-white">{title}</h3>
          <button onClick={onClose} className="text-dark-muted hover:text-white p-1 -mr-1 text-xl leading-none">×</button>
        </div>
        <div className="px-5 py-4">{children}</div>
      </div>
    </div>
  );
}
