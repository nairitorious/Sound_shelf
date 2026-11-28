import { type FormEvent, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Button } from '../components/ui/Button';
import { useLogin } from '../hooks/useAuth';
import { ApiError } from '../lib/api';

function safeNextPath(nextParam: string | null): string {
  if (
    !nextParam ||
    !nextParam.startsWith('/') ||
    nextParam.startsWith('//') ||
    nextParam.startsWith('/\\')
  ) {
    return '/';
  }
  return nextParam;
}

export function LoginPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const login = useLogin();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; password?: string }>({});
  const [serverError, setServerError] = useState<string | null>(null);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setServerError(null);

    const errors: { email?: string; password?: string } = {};
    if (!email.trim() || !email.includes('@')) {
      errors.email = 'Please enter a valid email address.';
    }
    if (!password) {
      errors.password = 'Please enter your password.';
    }
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    login.mutate(
      { email: email.trim(), password },
      {
        onSuccess: () => {
          navigate(safeNextPath(searchParams.get('next')), { replace: true });
        },
        onError: (err) => {
          if (err instanceof ApiError) {
            setServerError(err.message);
          } else {
            setServerError('Unable to sign in right now. Please try again.');
          }
        },
      },
    );
  };

  return (
    <div className="mx-auto max-w-md py-8">
      <div className="rounded-card border border-border bg-surface p-6 sm:p-8">
        <h1 className="text-2xl font-bold tracking-tight">Log in to Soundshelf</h1>
        <p className="mt-1 text-sm text-muted">
          Access your account and saved music.
        </p>

        {serverError && (
          <div
            role="alert"
            className="mt-4 rounded-btn border border-danger/50 bg-danger/10 px-3 py-2 text-sm text-danger"
          >
            {serverError}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
          <div>
            <label htmlFor="login-email" className="block text-sm font-medium text-text">
              Email
            </label>
            <input
              id="login-email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-1.5 w-full rounded-btn border border-border bg-bg px-3 py-2 text-sm text-text placeholder:text-muted focus:border-accent focus:outline-none"
              placeholder="demo@soundshelf.test"
            />
            {fieldErrors.email && (
              <p className="mt-1 text-xs text-danger">{fieldErrors.email}</p>
            )}
          </div>

          <div>
            <label htmlFor="login-password" className="block text-sm font-medium text-text">
              Password
            </label>
            <input
              id="login-password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-1.5 w-full rounded-btn border border-border bg-bg px-3 py-2 text-sm text-text placeholder:text-muted focus:border-accent focus:outline-none"
            />
            {fieldErrors.password && (
              <p className="mt-1 text-xs text-danger">{fieldErrors.password}</p>
            )}
          </div>

          <Button type="submit" loading={login.isPending} className="w-full">
            Log in
          </Button>
        </form>

        <p className="mt-6 text-center text-sm text-muted">
          New to Soundshelf?{' '}
          <Link to="/signup" className="font-medium text-accent hover:underline">
            Create an account
          </Link>
        </p>
      </div>
    </div>
  );
}
