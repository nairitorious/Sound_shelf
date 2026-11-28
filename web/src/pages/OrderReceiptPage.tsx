import { useQuery } from '@tanstack/react-query';
import clsx from 'clsx';
import { Printer } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { ErrorState } from '../components/states/ErrorState';
import { Skeleton } from '../components/states/Skeleton';
import { Button } from '../components/ui/Button';
import { PriceTag } from '../components/ui/PriceTag';
import { apiFetch } from '../lib/api';
import type { OrderDTO } from '../lib/types';

export function OrderReceiptPage() {
  const { id } = useParams<{ id: string }>();

  const orderQuery = useQuery({
    queryKey: ['order', id],
    enabled: Boolean(id),
    queryFn: () => apiFetch<OrderDTO>(`/orders/${id}`),
  });

  if (orderQuery.isLoading) {
    return (
      <div className="mx-auto max-w-2xl space-y-4">
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (orderQuery.isError || !orderQuery.data) {
    return (
      <ErrorState
        message="Could not load order receipt."
        onRetry={() => void orderQuery.refetch()}
      />
    );
  }

  const order = orderQuery.data;

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div className="no-print flex items-center justify-between">
        <Link to="/orders" className="text-sm font-medium text-accent hover:underline">
          ← Back to orders
        </Link>
        <Button variant="secondary" size="sm" onClick={() => window.print()}>
          <Printer className="h-4 w-4" aria-hidden="true" />
          Print
        </Button>
      </div>

      <article className="space-y-6 rounded-card border border-border bg-surface p-6 sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-muted">
              Soundshelf Receipt
            </p>
            <h1 className="mt-1 font-mono text-2xl font-bold">{order.receiptNumber}</h1>
          </div>
          <span
            className={clsx(
              'rounded-full px-3 py-1 text-xs font-semibold',
              order.status === 'PAID' && 'bg-success/15 text-success',
              order.status === 'FAILED' && 'bg-danger/15 text-danger',
              order.status === 'PENDING' && 'bg-border text-muted',
            )}
          >
            {order.status}
          </span>
        </div>

        <dl className="grid grid-cols-2 gap-4 text-sm sm:grid-cols-3">
          <div>
            <dt className="text-xs text-muted">Order date</dt>
            <dd className="mt-0.5 font-medium">
              {new Date(order.createdAt).toLocaleString('en-IN', {
                dateStyle: 'medium',
                timeStyle: 'short',
              })}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-muted">Paid at</dt>
            <dd className="mt-0.5 font-medium">
              {order.paidAt
                ? new Date(order.paidAt).toLocaleString('en-IN', {
                    dateStyle: 'medium',
                    timeStyle: 'short',
                  })
                : '—'}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-muted">Provider</dt>
            <dd className="mt-0.5 font-medium uppercase">{order.provider}</dd>
          </div>
        </dl>

        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-border text-xs text-muted">
              <th className="py-2 font-medium">Item</th>
              <th className="py-2 font-medium">Type</th>
              <th className="py-2 text-right font-medium">Price</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {order.items.map((item) => (
              <tr key={`${item.itemType}:${item.itemId}`}>
                <td className="py-3">
                  <p className="font-medium">{item.title}</p>
                  <p className="text-xs text-muted">{item.artistName}</p>
                </td>
                <td className="py-3 text-xs text-muted">{item.itemType}</td>
                <td className="py-3 text-right font-semibold">
                  <PriceTag paise={item.pricePaise} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="flex items-center justify-between border-t border-border pt-4 text-lg font-bold">
          <span>Total</span>
          <PriceTag paise={order.totalPaise} />
        </div>
      </article>
    </div>
  );
}
