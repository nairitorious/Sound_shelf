import { useQuery } from '@tanstack/react-query';
import { CheckCircle2, XCircle } from 'lucide-react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { ErrorState } from '../components/states/ErrorState';
import { Skeleton } from '../components/states/Skeleton';
import { PriceTag } from '../components/ui/PriceTag';
import { apiFetch } from '../lib/api';
import type { OrderDTO } from '../lib/types';

export function OrderConfirmationPage() {
  const { id } = useParams<{ id: string }>();
  const location = useLocation();
  const stateError = (location.state as { errorMessage?: string } | null)?.errorMessage;

  const orderQuery = useQuery({
    queryKey: ['order', id],
    enabled: Boolean(id),
    queryFn: () => apiFetch<OrderDTO>(`/orders/${id}`),
  });

  if (orderQuery.isLoading) {
    return (
      <div className="mx-auto max-w-xl space-y-4">
        <Skeleton className="h-40 w-full" />
        <Skeleton className="h-32 w-full" />
      </div>
    );
  }

  if (orderQuery.isError || !orderQuery.data) {
    return (
      <ErrorState
        message="Could not load order confirmation."
        onRetry={() => void orderQuery.refetch()}
      />
    );
  }

  const order = orderQuery.data;

  if (order.status === 'FAILED') {
    return (
      <div className="mx-auto max-w-xl space-y-6 rounded-card border border-danger/50 bg-surface p-6 text-center">
        <XCircle className="mx-auto h-12 w-12 text-danger" aria-hidden="true" />
        <div className="space-y-1">
          <h1 className="text-2xl font-bold">Payment failed</h1>
          <p className="text-sm text-muted">
            {stateError ?? 'Your payment could not be completed. Your cart items are still saved.'}
          </p>
        </div>
        <div className="flex justify-center gap-3">
          <Link
            to="/checkout"
            className="rounded-btn bg-accent px-4 py-2 text-sm font-medium text-accent-fg hover:opacity-90"
          >
            Try again
          </Link>
          <Link
            to="/cart"
            className="rounded-btn border border-border bg-bg px-4 py-2 text-sm font-medium hover:border-accent/60"
          >
            Back to cart
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-xl space-y-6 rounded-card border border-border bg-surface p-6">
      <div className="flex items-start gap-3">
        <CheckCircle2 className="mt-0.5 h-8 w-8 shrink-0 text-success" aria-hidden="true" />
        <div>
          <h1 className="text-2xl font-bold">Order confirmed</h1>
          <p className="text-sm text-muted">
            Receipt <span className="font-mono font-semibold text-text">{order.receiptNumber}</span>
          </p>
        </div>
      </div>

      <ul className="divide-y divide-border rounded-card border border-border bg-bg px-4">
        {order.items.map((item) => (
          <li
            key={`${item.itemType}:${item.itemId}`}
            className="flex items-center justify-between py-3 text-sm"
          >
            <div>
              <p className="font-medium">{item.title}</p>
              <p className="text-xs text-muted">{item.artistName}</p>
            </div>
            <PriceTag paise={item.pricePaise} className="font-semibold" />
          </li>
        ))}
      </ul>

      <div className="flex items-center justify-between text-base font-bold">
        <span>Total paid</span>
        <PriceTag paise={order.totalPaise} />
      </div>

      <div className="flex flex-wrap gap-3">
        <Link
          to="/library"
          className="rounded-btn bg-accent px-4 py-2 text-sm font-medium text-accent-fg hover:opacity-90"
        >
          Go to My library
        </Link>
        <Link
          to={`/orders/${order.id}`}
          className="rounded-btn border border-border bg-bg px-4 py-2 text-sm font-medium hover:border-accent/60"
        >
          View receipt
        </Link>
      </div>
    </div>
  );
}
