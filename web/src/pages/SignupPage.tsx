import { type FormEvent, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Button } from '../components/ui/Button';
import { useSignup } from '../hooks/useAuth';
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

export function SignupPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const signup = useSignup();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<{
    name?: string;
    email?: string;
    password?: string;
  }>({});
  const [serverError, setServerError] = useState<string | null>(null);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setServerError(null);

    const errors: { name?: string; email?: string; password?: string } = {};
    if (!name.trim() || name.trim().length > 60) {
      errors.name = 'Name must be between 1 and 60 characters.';
    }
    if (!email.trim() || !email.includes('@')) {
      errors.email = 'Please enter a valid email address.';
    }
    if (password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
      errors.password = 'Password must be at least 8 characters with 1 letter and 1 number.';
    }
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    signup.mutate(
      { name: name.trim(), email: email.trim(), password },
      {
        onSuccess: () => {
          navigate(safeNextPath(searchParams.get('next')), { replace: true });
        },
        onError: (err) => {
          if (err instanceof ApiError) {
            setServerError(err.message);
          } else {
            setServerError('Unable to create account right now. Please try again.');
          }
        },
      },
    );
  };

  return (
    <div className="mx-auto max-w-md py-8">
      <div className="rounded-card border border-border bg-surface p-6 sm:p-8">
        <h1 className="text-2xl font-bold tracking-tight">Create your account</h1>
        <p className="mt-1 text-sm text-muted">
          Discover, preview, and collect digital releases.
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
            <label htmlFor="signup-name" className="block text-sm font-medium text-text">
              Name
            </label>
            <input
              id="signup-name"
              type="text"
              autoComplete="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="mt-1.5 w-full rounded-btn border border-border bg-bg px-3 py-2 text-sm text-text placeholder:text-muted focus:border-accent focus:outline-none"
              placeholder="Aarav Mehta"
            />
            {fieldErrors.name && (
              <p className="mt-1 text-xs text-danger">{fieldErrors.name}</p>
            )}
          </div>

          <div>
            <label htmlFor="signup-email" className="block text-sm font-medium text-text">
              Email
            </label>
            <input
              id="signup-email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-1.5 w-full rounded-btn border border-border bg-bg px-3 py-2 text-sm text-text placeholder:text-muted focus:border-accent focus:outline-none"
              placeholder="you@example.com"
            />
            {fieldErrors.email && (
              <p className="mt-1 text-xs text-danger">{fieldErrors.email}</p>
            )}
          </div>

          <div>
            <label htmlFor="signup-password" className="block text-sm font-medium text-text">
              Password
            </label>
            <input
              id="signup-password"
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              aria-describedby="password-rules"
              className="mt-1.5 w-full rounded-btn border border-border bg-bg px-3 py-2 text-sm text-text placeholder:text-muted focus:border-accent focus:outline-none"
            />
            <p id="password-rules" className="mt-1 text-xs text-muted">
              At least 8 characters, including 1 letter and 1 number.
            </p>
            {fieldErrors.password && (
              <p className="mt-1 text-xs text-danger">{fieldErrors.password}</p>
            )}
          </div>

          <Button type="submit" loading={signup.isPending} className="w-full">
            Sign up
          </Button>
        </form>

        <p className="mt-6 text-center text-sm text-muted">
          Already have an account?{' '}
          <Link to="/login" className="font-medium text-accent hover:underline">
            Log in
          </Link>
        </p>
      </div>
    </div>
  );
}
