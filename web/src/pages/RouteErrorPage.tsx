import { isRouteErrorResponse, Link, useRouteError } from 'react-router-dom';
import { ErrorState } from '../components/states/ErrorState';

export function RouteErrorPage() {
  const error = useRouteError();
  const message = isRouteErrorResponse(error)
    ? `${error.status} — ${error.statusText || 'Unexpected route error'}`
    : error instanceof Error
      ? error.message
      : 'Something went wrong.';

  return (
    <div className="mx-auto max-w-lg px-4 py-16">
      <h1 className="sr-only">Error</h1>
      <ErrorState message={message} onRetry={() => window.location.reload()} />
      <div className="mt-4 text-center">
        <Link to="/" className="text-sm font-medium text-accent hover:underline">
          Return home
        </Link>
      </div>
    </div>
  );
}
