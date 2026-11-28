import { Disc3, LogOut, Moon, Search, Sun, X } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useLogout, useMe } from '../../hooks/useAuth';
import { useTheme } from '../../store/theme';
import { useToast } from '../../store/toast';
import { Button } from '../ui/Button';

export function NavBar() {
  const { data: user } = useMe();
  const logout = useLogout();
  const { theme, toggleTheme } = useTheme();
  const pushToast = useToast((s) => s.push);
  const navigate = useNavigate();

  const [query, setQuery] = useState('');
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);

  const handleSearch = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) {
      navigate('/search');
    } else {
      navigate(`/search?q=${encodeURIComponent(trimmed)}`);
    }
    setMobileSearchOpen(false);
  };

  const handleLogout = () => {
    logout.mutate(undefined, {
      onSuccess: () => {
        pushToast('Logged out', 'info');
        navigate('/');
      },
    });
  };

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-bg/95 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-[1280px] items-center justify-between gap-2 px-3 sm:gap-3 sm:px-4 lg:px-6">
        <div className="flex min-w-0 items-center gap-4 sm:gap-6">
          <Link
            to="/"
            className="flex shrink-0 items-center gap-1.5 text-base font-bold tracking-tight text-text sm:gap-2 sm:text-lg"
          >
            <Disc3 className="h-5 w-5 text-accent sm:h-6 sm:w-6" aria-hidden="true" />
            <span>Soundshelf</span>
          </Link>
          <nav aria-label="Main navigation" className="hidden items-center gap-4 sm:flex">
            <Link
              to="/search"
              className="text-sm font-medium text-muted transition-colors hover:text-text"
            >
              Browse
            </Link>
          </nav>
        </div>

        <form onSubmit={handleSearch} className="hidden max-w-md flex-1 sm:block" role="search">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search tracks, albums, artists..."
              aria-label="Search music"
              className="w-full rounded-full border border-border bg-surface py-1.5 pl-9 pr-4 text-sm text-text placeholder:text-muted focus:border-accent focus:outline-none"
            />
          </div>
        </form>

        <div className="flex shrink-0 items-center gap-1 sm:gap-2">
          <button
            type="button"
            onClick={() => setMobileSearchOpen((v) => !v)}
            aria-label={mobileSearchOpen ? 'Close search' : 'Open search'}
            className="rounded-btn p-1.5 text-muted hover:bg-surface hover:text-text sm:hidden"
          >
            {mobileSearchOpen ? <X className="h-4 w-4" /> : <Search className="h-4 w-4" />}
          </button>

          <Link
            to="/search"
            className="rounded-btn px-1.5 py-1 text-xs font-medium text-muted hover:text-text sm:hidden"
          >
            Browse
          </Link>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            className="rounded-btn border border-border bg-surface p-1.5 text-text hover:border-accent/60 sm:p-2"
          >
            {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>

          {user ? (
            <div className="flex items-center gap-1.5 sm:gap-2">
              <span className="hidden text-sm font-medium text-text sm:inline">{user.name}</span>
              <Button
                variant="secondary"
                size="sm"
                onClick={handleLogout}
                loading={logout.isPending}
                aria-label="Log out"
                className="px-2 py-1 sm:px-3 sm:py-1.5"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                <span className="hidden sm:inline">Log out</span>
              </Button>
            </div>
          ) : (
            <div className="flex items-center gap-1 sm:gap-2">
              <Link
                to="/login"
                className="whitespace-nowrap rounded-btn border border-border bg-surface px-2 py-1 text-xs font-medium text-text hover:border-accent/60 sm:px-3 sm:py-1.5 sm:text-sm"
              >
                Log in
              </Link>
              <Link
                to="/signup"
                className="whitespace-nowrap rounded-btn bg-accent px-2 py-1 text-xs font-medium text-accent-fg hover:opacity-90 sm:px-3 sm:py-1.5 sm:text-sm"
              >
                Sign up
              </Link>
            </div>
          )}
        </div>
      </div>

      {mobileSearchOpen && (
        <form
          onSubmit={handleSearch}
          role="search"
          className="border-t border-border px-4 py-2.5 sm:hidden"
        >
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
              aria-hidden="true"
            />
            <input
              type="search"
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search tracks, albums, artists..."
              aria-label="Search music"
              className="w-full rounded-full border border-border bg-surface py-1.5 pl-9 pr-4 text-sm text-text placeholder:text-muted focus:border-accent focus:outline-none"
            />
          </div>
        </form>
      )}
    </header>
  );
}
