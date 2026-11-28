import { AlertCircle } from 'lucide-react';
import { Button } from '../ui/Button';

export function ErrorState({
  message = 'Something went wrong while loading this page.',
  onRetry,
}: {
  message?: string;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="flex flex-col items-center justify-center rounded-card border border-danger/40 bg-surface px-6 py-12 text-center"
    >
      <AlertCircle className="mb-3 h-8 w-8 text-danger" aria-hidden="true" />
      <p className="text-sm font-medium text-text">{message}</p>
      {onRetry && (
        <Button variant="secondary" size="sm" className="mt-4" onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  );
}
