import clsx from 'clsx';
import { X } from 'lucide-react';
import { useToast } from '../store/toast';

export function Toaster() {
  const toasts = useToast((s) => s.toasts);
  const dismiss = useToast((s) => s.dismiss);

  return (
    <div
      aria-live="polite"
      aria-atomic="true"
      className="pointer-events-none fixed right-4 top-20 z-50 flex w-full max-w-sm flex-col gap-2"
    >
      {toasts.map((t) => (
        <div
          key={t.id}
          role="status"
          className={clsx(
            'pointer-events-auto flex items-center justify-between gap-3 rounded-card border bg-surface px-4 py-3 text-sm shadow-lg',
            t.tone === 'error' && 'border-danger/60 text-text',
            t.tone === 'success' && 'border-success/60 text-text',
            t.tone === 'info' && 'border-border text-text',
          )}
        >
          <span>{t.message}</span>
          <button
            type="button"
            onClick={() => dismiss(t.id)}
            aria-label="Dismiss notification"
            className="rounded p-1 text-muted hover:text-text"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      ))}
    </div>
  );
}
