import { ShoppingBag, Trash2, X } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useMe } from '../hooks/useAuth';
import { useCart } from '../hooks/useCart';
import { useCartStore } from '../store/cart';
import { Button } from './ui/Button';
import { PriceTag } from './ui/PriceTag';

export function CartDrawer() {
  const drawerOpen = useCartStore((s) => s.drawerOpen);
  const closeDrawer = useCartStore((s) => s.closeDrawer);
  const { cart, removeItem, isRemoving } = useCart();
  const { data: user } = useMe();
  const navigate = useNavigate();

  const panelRef = useRef<HTMLDivElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!drawerOpen) return;

    previousFocusRef.current = document.activeElement as HTMLElement | null;
    const panel = panelRef.current;

    const focusFirst = () => {
      const focusable = panel?.querySelectorAll<HTMLElement>(
        'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
      );
      focusable?.[0]?.focus();
    };
    const timer = window.setTimeout(focusFirst, 10);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeDrawer();
        return;
      }
      if (e.key !== 'Tab' || !panel) return;
      const focusable = Array.from(
        panel.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      );
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', onKeyDown);
      previousFocusRef.current?.focus();
    };
  }, [drawerOpen, closeDrawer]);

  if (!drawerOpen) return null;

  const handleCheckout = () => {
    closeDrawer();
    navigate(user ? '/checkout' : '/login?next=%2Fcheckout');
  };

  return (
    <div className="fixed inset-0 z-[60] flex justify-end bg-black/60 backdrop-blur-sm">
      <div
        className="flex-1"
        onClick={closeDrawer}
        aria-hidden="true"
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label="Shopping cart"
        className="flex h-full w-full max-w-md flex-col border-l border-border bg-surface text-text shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-border px-5 py-4">
          <div className="flex items-center gap-2">
            <ShoppingBag className="h-5 w-5 text-accent" aria-hidden="true" />
            <h2 className="text-base font-bold">Your cart ({cart.itemCount})</h2>
          </div>
          <button
            type="button"
            onClick={closeDrawer}
            aria-label="Close cart"
            className="rounded-btn p-1.5 text-muted hover:bg-bg hover:text-text"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          {cart.items.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center text-center">
              <ShoppingBag className="mb-3 h-10 w-10 text-muted" aria-hidden="true" />
              <p className="text-sm font-medium">Your cart is empty</p>
              <p className="mt-1 text-xs text-muted">
                Browse tracks and albums to add them here.
              </p>
            </div>
          ) : (
            <ul className="space-y-3">
              {cart.items.map((item) => (
                <li
                  key={`${item.itemType}:${item.itemId}`}
                  className="flex items-center gap-3 rounded-card border border-border bg-bg p-3"
                >
                  <img
                    src={item.coverUrl}
                    alt={`Cover of ${item.title} by ${item.artistName}`}
                    className="h-12 w-12 shrink-0 rounded object-cover"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{item.title}</p>
                    <p className="truncate text-xs text-muted">
                      {item.artistName} · {item.itemType === 'ALBUM' ? 'Album' : 'Track'}
                    </p>
                  </div>
                  <PriceTag paise={item.pricePaise} className="shrink-0 text-sm font-semibold" />
                  <button
                    type="button"
                    onClick={() => removeItem(item)}
                    disabled={isRemoving}
                    aria-label={`Remove ${item.title} from cart`}
                    className="rounded p-1.5 text-muted hover:text-danger disabled:opacity-50"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        {cart.items.length > 0 && (
          <div className="space-y-3 border-t border-border p-5">
            <div className="flex items-center justify-between text-base font-bold">
              <span>Total</span>
              <PriceTag paise={cart.totalPaise} />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Link
                to="/cart"
                onClick={closeDrawer}
                className="inline-flex items-center justify-center rounded-btn border border-border bg-bg px-4 py-2 text-sm font-medium hover:border-accent/60"
              >
                View cart
              </Link>
              <Button onClick={handleCheckout}>Checkout</Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
