import { Clock } from 'lucide-react';
import { Link } from 'react-router-dom';
import { EmptyState } from '../components/states/EmptyState';

export function ComingSoonPage({ title }: { title: string }) {
  return (
    <div className="py-8">
      <h1 className="sr-only">{title}</h1>
      <EmptyState
        icon={<Clock className="h-8 w-8" aria-hidden="true" />}
        title={`${title} — Coming soon`}
        description="This feature will be available in Phase 2."
        action={
          <Link
            to="/"
            className="rounded-btn bg-accent px-4 py-2 text-sm font-medium text-accent-fg hover:opacity-90"
          >
            Back to store
          </Link>
        }
      />
    </div>
  );
}
