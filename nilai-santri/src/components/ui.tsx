import { useEffect, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { inisial, PENGAJUAN_LABEL, STATUS_LABEL, statusTone } from '../lib/format';

export function BrandMark({ gold = false, size = 38 }: { gold?: boolean; size?: number }) {
  return (
    <span className={`brand-mark${gold ? ' gold' : ''}`} style={{ width: size, height: size, flexBasis: size, borderRadius: Math.round(size * 0.32) }}>
      <svg width={size * 0.6} height={size * 0.6} viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path d="M5 19V10.2c0-2.1 1.3-3.7 3.2-4.5V4.4c0-.8.6-1.4 1.4-1.4h4.8c.8 0 1.4.6 1.4 1.4v1.3c1.9.8 3.2 2.4 3.2 4.5V19" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M3.5 19h17M8.5 19v-4.2c0-1.1.9-2 2-2h3c1.1 0 2 .9 2 2V19M9.8 8.6h4.4" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </span>
  );
}

export function Avatar({ nama, gold = false }: { nama: string; gold?: boolean }) {
  return <span className={`avatar${gold ? ' gold' : ''}`}>{inisial(nama)}</span>;
}

export function Badge({ tone, children }: { tone: 'green' | 'amber' | 'red' | 'blue' | 'gray' | 'violet' | 'gold'; children: ReactNode }) {
  return <span className={`badge badge-${tone}`}>{children}</span>;
}

export function StatusBadge({ status }: { status: string }) {
  const label = STATUS_LABEL[status as keyof typeof STATUS_LABEL] ?? PENGAJUAN_LABEL[status as keyof typeof PENGAJUAN_LABEL] ?? status;
  return <span className={`badge badge-${statusTone(status)}`}>{label}</span>;
}

export function PageHead({
  eyebrow,
  title,
  subtitle,
  actions,
}: {
  eyebrow: string;
  title: string;
  subtitle?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="page-head">
      <div>
        <div className="eyebrow">{eyebrow}</div>
        <h1 className="page-title">{title}</h1>
        {subtitle && <p className="page-sub">{subtitle}</p>}
      </div>
      {actions && <div className="page-actions">{actions}</div>}
    </div>
  );
}

export function EmptyState({ icon, title, text, action }: { icon: ReactNode; title: string; text?: ReactNode; action?: ReactNode }) {
  return (
    <div className="empty">
      <div className="ic">{icon}</div>
      <strong>{title}</strong>
      {text && <p>{text}</p>}
      {action && <div className="mt-3">{action}</div>}
    </div>
  );
}

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  children,
  footer,
  size = 'normal',
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: ReactNode;
  footer?: ReactNode;
  size?: 'normal' | 'wide' | 'narrow';
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);

  if (!open) return null;
  const sizeClass = size === 'wide' ? ' wide' : size === 'narrow' ? ' narrow' : '';
  return createPortal(
    <div className="modal-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className={`modal${sizeClass}`} role="dialog" aria-modal="true" aria-label={title}>
        <div className="modal-head">
          <div>
            <h3>{title}</h3>
            {subtitle && <p>{subtitle}</p>}
          </div>
          <button type="button" className="modal-close" onClick={onClose} aria-label="Tutup">
            <X size={17} />
          </button>
        </div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}

export function InfoRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <>
      <dt>{label}</dt>
      <dd>{children}</dd>
    </>
  );
}

export function StatCard({
  label,
  value,
  foot,
  icon,
  tone = '',
}: {
  label: string;
  value: ReactNode;
  foot?: ReactNode;
  icon: ReactNode;
  tone?: '' | 'gold' | 'blue' | 'violet' | 'red';
}) {
  return (
    <div className="stat-card">
      <div className="stat-top">
        <span className="stat-label">{label}</span>
        <span className={`stat-ic ${tone}`}>{icon}</span>
      </div>
      <div className="stat-value">{value}</div>
      {foot && <div className="stat-foot">{foot}</div>}
    </div>
  );
}
