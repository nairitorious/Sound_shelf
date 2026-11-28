import { Link } from 'react-router-dom';

export function NotFoundPage() {
  return (
    <div className="mx-auto max-w-md py-16 text-center">
      <h1 className="text-2xl font-bold">Page not found</h1>
      <p className="mt-2 text-sm text-muted">
        The page you are looking for does not exist.
      </p>
      <Link
        to="/"
        className="mt-6 inline-block rounded-btn bg-accent px-4 py-2 text-sm font-medium text-accent-fg hover:opacity-90"
      >
        Go home
      </Link>
    </div>
  );
}
