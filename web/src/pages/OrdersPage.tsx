import { useQuery } from '@tanstack/react-query';
import clsx from 'clsx';
import { Receipt } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { EmptyState } from '../components/states/EmptyState';
import { ErrorState } from '../components/states/ErrorState';
import { Skeleton } from '../components/states/Skeleton';
import { Button } from '../components/ui/Button';
import { PriceTag } from '../components/ui/PriceTag';
import { apiFetch } from '../lib/api';
import type { OrderDTO, Paged } from '../lib/types';

export function OrdersPage() {
  const [page, setPage] = useState(1);
  const limit = 20;

  const ordersQuery = useQuery({
    queryKey: ['orders', { page, limit }],
    queryFn: () => apiFetch<Paged<OrderDTO>>(`/orders?page=${page}&limit=${limit}`),
  });

  if (ordersQuery.isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-40" />
        <Skeleton className="h-20 w-full" />
        <Skeleton className="h-20 w-full" />
      </div>
    );
  }

  if (ordersQuery.isError || !ordersQuery.data) {
    return (
      <ErrorState
        message="Could not load order history."
        onRetry={() => void ordersQuery.refetch()}
      />
    );
  }

  const { items, total } = ordersQuery.data;
  const totalPages = Math.max(1, Math.ceil(total / limit));

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold tracking-tight">Order History</h1>

      {items.length === 0 ? (
        <EmptyState
          icon={<Receipt className="h-8 w-8" aria-hidden="true" />}
          title="No orders yet"
          description="Your completed and pending purchases will appear here."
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
        <>
          <div className="space-y-3">
            {items.map((order) => (
              <Link
                key={order.id}
                to={`/orders/${order.id}`}
                className="flex flex-wrap items-center justify-between gap-4 rounded-card border border-border bg-surface p-4 transition-colors hover:border-accent/60"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2.5">
                    <span className="font-mono text-sm font-bold">{order.receiptNumber}</span>
                    <span
                      className={clsx(
                        'rounded-full px-2.5 py-0.5 text-xs font-semibold',
                        order.status === 'PAID' && 'bg-success/15 text-success',
                        order.status === 'FAILED' && 'bg-danger/15 text-danger',
                        order.status === 'PENDING' && 'bg-border text-muted',
                      )}
                    >
                      {order.status}
                    </span>
                  </div>
                  <p className="text-xs text-muted">
                    {new Date(order.createdAt).toLocaleDateString('en-IN', {
                      dateStyle: 'medium',
                    })}{' '}
                    · {order.items.length} {order.items.length === 1 ? 'item' : 'items'}
                  </p>
                </div>

                <div className="flex items-center gap-4">
                  <PriceTag paise={order.totalPaise} className="text-base font-bold" />
                  <span className="text-xs font-medium text-accent">View receipt</span>
                </div>
              </Link>
            ))}
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-between pt-2">
              <Button
                variant="secondary"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
              >
                Previous
              </Button>
              <span className="text-xs text-muted">
                Page {page} of {totalPages}
              </span>
              <Button
                variant="secondary"
                size="sm"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
