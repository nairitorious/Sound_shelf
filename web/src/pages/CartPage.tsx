import { ShoppingBag, Trash2 } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { EmptyState } from '../components/states/EmptyState';
import { ErrorState } from '../components/states/ErrorState';
import { Skeleton } from '../components/states/Skeleton';
import { Button } from '../components/ui/Button';
import { PriceTag } from '../components/ui/PriceTag';
import { useMe } from '../hooks/useAuth';
import { useCart } from '../hooks/useCart';

export function CartPage() {
  const { data: user } = useMe();
  const { cart, isLoading, isError, refetch, removeItem, isRemoving } = useCart();
  const navigate = useNavigate();

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-40" />
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-24 w-full" />
      </div>
    );
  }

  if (isError) {
    return <ErrorState message="Could not load your cart." onRetry={() => void refetch()} />;
  }

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold tracking-tight">Shopping Cart</h1>

      {cart.items.length === 0 ? (
        <EmptyState
          icon={<ShoppingBag className="h-8 w-8" aria-hidden="true" />}
          title="Your cart is empty"
          description="Explore albums and tracks to start building your order."
          action={
            <Link
              to="/"
              className="rounded-btn bg-accent px-4 py-2 text-sm font-medium text-accent-fg hover:opacity-90"
            >
              Browse music
            </Link>
          }
        />
      ) : (
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="space-y-3 lg:col-span-2">
            {cart.items.map((item) => (
              <div
                key={`${item.itemType}:${item.itemId}`}
                className="flex items-center gap-4 rounded-card border border-border bg-surface p-4"
              >
                <img
                  src={item.coverUrl}
                  alt={`Cover of ${item.title} by ${item.artistName}`}
                  className="h-16 w-16 shrink-0 rounded object-cover"
                />
                <div className="min-w-0 flex-1">
                  <Link
                    to={item.itemType === 'ALBUM' ? `/album/${item.itemId}` : `/track/${item.itemId}`}
                    className="block truncate text-base font-semibold hover:underline"
                  >
                    {item.title}
                  </Link>
                  <p className="truncate text-sm text-muted">
                    {item.artistName} · {item.itemType === 'ALBUM' ? 'Album' : 'Track'}
                  </p>
                </div>
                <PriceTag paise={item.pricePaise} className="shrink-0 text-base font-bold" />
                <button
                  type="button"
                  onClick={() => removeItem(item)}
                  disabled={isRemoving}
                  aria-label={`Remove ${item.title}`}
                  className="rounded-btn p-2 text-muted hover:bg-bg hover:text-danger disabled:opacity-50"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>

          <div className="h-fit space-y-4 rounded-card border border-border bg-surface p-6">
            <h2 className="text-lg font-bold">Order summary</h2>
            <div className="flex items-center justify-between text-sm text-muted">
              <span>Items ({cart.itemCount})</span>
              <PriceTag paise={cart.totalPaise} />
            </div>
            <div className="flex items-center justify-between border-t border-border pt-3 text-base font-bold">
              <span>Total</span>
              <PriceTag paise={cart.totalPaise} />
            </div>
            <Button
              className="w-full"
              onClick={() => navigate(user ? '/checkout' : '/login?next=%2Fcheckout')}
            >
              Checkout
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
