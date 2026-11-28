import {
  ChevronDown,
  Disc3,
  Heart,
  Library,
  LogOut,
  Moon,
  Receipt,
  Search,
  Shield,
  ShoppingBag,
  Sun,
  User,
  X,
} from 'lucide-react';
import { type FormEvent, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useLogout, useMe } from '../../hooks/useAuth';
import { useCart } from '../../hooks/useCart';
import { useCartStore } from '../../store/cart';
import { useTheme } from '../../store/theme';
import { useToast } from '../../store/toast';

export function NavBar() {
  const { data: user } = useMe();
  const logout = useLogout();
  const { cart } = useCart();
  const openDrawer = useCartStore((s) => s.openDrawer);
  const { theme, toggleTheme } = useTheme();
  const pushToast = useToast((s) => s.push);
  const navigate = useNavigate();

  const [query, setQuery] = useState('');
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [menuOpen]);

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
    setMenuOpen(false);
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
            {user && (
              <Link
                to="/library"
                className="text-sm font-medium text-muted transition-colors hover:text-text"
              >
                Library
              </Link>
            )}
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

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            className="rounded-btn border border-border bg-surface p-1.5 text-text hover:border-accent/60 sm:p-2"
          >
            {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>

          <button
            type="button"
            onClick={openDrawer}
            aria-label={`Open cart (${cart.itemCount} items)`}
            className="relative rounded-btn border border-border bg-surface p-1.5 text-text hover:border-accent/60 sm:p-2"
          >
            <ShoppingBag className="h-4 w-4" aria-hidden="true" />
            {cart.itemCount > 0 && (
              <span
                data-testid="cart-badge"
                className="absolute -right-1.5 -top-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-accent px-1 text-[10px] font-bold text-accent-fg"
              >
                {cart.itemCount}
              </span>
            )}
          </button>

          {user ? (
            <div ref={menuRef} className="relative">
              <button
                type="button"
                onClick={() => setMenuOpen((v) => !v)}
                aria-expanded={menuOpen}
                aria-haspopup="menu"
                aria-label="Account menu"
                className="flex items-center gap-1.5 rounded-btn border border-border bg-surface px-2 py-1.5 text-xs font-medium text-text hover:border-accent/60 sm:px-3 sm:text-sm"
              >
                <User className="h-4 w-4 text-accent" aria-hidden="true" />
                <span className="hidden max-w-[120px] truncate sm:inline">{user.name}</span>
                <ChevronDown className="h-3.5 w-3.5 text-muted" aria-hidden="true" />
              </button>

              {menuOpen && (
                <div
                  role="menu"
                  className="absolute right-0 mt-2 w-48 rounded-card border border-border bg-surface p-1.5 shadow-xl"
                >
                  <div className="border-b border-border px-3 py-2 text-xs text-muted">
                    Signed in as <span className="font-semibold text-text">{user.name}</span>
                  </div>
                  <Link
                    role="menuitem"
                    to="/library"
                    onClick={() => setMenuOpen(false)}
                    className="mt-1 flex items-center gap-2 rounded-btn px-3 py-2 text-sm hover:bg-bg"
                  >
                    <Library className="h-4 w-4 text-muted" aria-hidden="true" />
                    My library
                  </Link>
                  <Link
                    role="menuitem"
                    to="/orders"
                    onClick={() => setMenuOpen(false)}
                    className="flex items-center gap-2 rounded-btn px-3 py-2 text-sm hover:bg-bg"
                  >
                    <Receipt className="h-4 w-4 text-muted" aria-hidden="true" />
                    Orders
                  </Link>
                  <Link
                    role="menuitem"
                    to="/wishlist"
                    onClick={() => setMenuOpen(false)}
                    className="flex items-center gap-2 rounded-btn px-3 py-2 text-sm hover:bg-bg"
                  >
                    <Heart className="h-4 w-4 text-muted" aria-hidden="true" />
                    Wishlist
                  </Link>
                  {user.role === 'ADMIN' && (
                    <Link
                      role="menuitem"
                      to="/admin"
                      onClick={() => setMenuOpen(false)}
                      className="flex items-center gap-2 rounded-btn px-3 py-2 text-sm text-accent hover:bg-bg"
                    >
                      <Shield className="h-4 w-4" aria-hidden="true" />
                      Admin panel
                    </Link>
                  )}
                  <button
                    role="menuitem"
                    type="button"
                    onClick={handleLogout}
                    className="mt-1 flex w-full items-center gap-2 rounded-btn border-t border-border px-3 py-2 text-left text-sm text-danger hover:bg-bg"
                  >
                    <LogOut className="h-4 w-4" aria-hidden="true" />
                    Log out
                  </button>
                </div>
              )}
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
          className="flex items-center gap-2 border-t border-border px-3 py-2.5 sm:hidden"
        >
          <div className="relative flex-1">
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
          <Link
            to="/search"
            onClick={() => setMobileSearchOpen(false)}
            className="shrink-0 rounded-btn border border-border px-2.5 py-1.5 text-xs font-medium text-text"
          >
            Browse
          </Link>
        </form>
      )}
    </header>
  );
}
