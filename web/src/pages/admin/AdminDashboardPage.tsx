import { useQuery } from '@tanstack/react-query';
import { BarChart3, IndianRupee, Package, ShoppingCart } from 'lucide-react';
import { ErrorState } from '../../components/states/ErrorState';
import { Skeleton } from '../../components/states/Skeleton';
import { PriceTag } from '../../components/ui/PriceTag';
import { apiFetch } from '../../lib/api';
import { formatPaise } from '../../lib/format';
import type { AdminStatsDTO } from '../../lib/types';
import { AdminNav } from './AdminAlbumsPage';

export function AdminDashboardPage() {
  const statsQuery = useQuery({
    queryKey: ['admin', 'stats'],
    queryFn: () => apiFetch<AdminStatsDTO>('/admin/stats'),
  });

  if (statsQuery.isLoading) {
    return (
      <div className="space-y-6">
        <AdminNav active="dashboard" />
        <div className="grid gap-4 sm:grid-cols-3">
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-28 w-full" />
        </div>
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (statsQuery.isError || !statsQuery.data) {
    return (
      <div className="space-y-6">
        <AdminNav active="dashboard" />
        <ErrorState
          message="Could not load sales statistics."
          onRetry={() => void statsQuery.refetch()}
        />
      </div>
    );
  }

  const stats = statsQuery.data;
  const maxDaily = Math.max(1, ...stats.daily.map((d) => d.revenuePaise));

  return (
    <div className="space-y-8">
      <AdminNav active="dashboard" />

      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold tracking-tight">Sales Dashboard (30 days)</h1>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-card border border-border bg-surface p-5">
          <div className="flex items-center justify-between text-xs font-medium text-muted">
            <span>Revenue (30d)</span>
            <IndianRupee className="h-4 w-4 text-accent" aria-hidden="true" />
          </div>
          <p className="mt-2 text-2xl font-bold">
            <PriceTag paise={stats.revenuePaise} />
          </p>
        </div>

        <div className="rounded-card border border-border bg-surface p-5">
          <div className="flex items-center justify-between text-xs font-medium text-muted">
            <span>Paid orders (30d)</span>
            <ShoppingCart className="h-4 w-4 text-accent" aria-hidden="true" />
          </div>
          <p className="mt-2 text-2xl font-bold">{stats.orderCount}</p>
        </div>

        <div className="rounded-card border border-border bg-surface p-5">
          <div className="flex items-center justify-between text-xs font-medium text-muted">
            <span>Units sold (30d)</span>
            <Package className="h-4 w-4 text-accent" aria-hidden="true" />
          </div>
          <p className="mt-2 text-2xl font-bold">{stats.unitsSold}</p>
        </div>
      </div>

      <section aria-labelledby="revenue-chart-heading" className="space-y-4 rounded-card border border-border bg-surface p-6">
        <div className="flex items-center gap-2">
          <BarChart3 className="h-5 w-5 text-accent" aria-hidden="true" />
          <h2 id="revenue-chart-heading" className="text-lg font-bold">
            Daily revenue
          </h2>
        </div>

        <svg
          viewBox="0 0 600 180"
          role="img"
          aria-label="Daily revenue bar chart for the last 30 days"
          className="h-48 w-full"
        >
          {stats.daily.map((day, idx) => {
            const barHeight = Math.round((day.revenuePaise / maxDaily) * 140);
            const x = idx * 20 + 2;
            const y = 160 - barHeight;
            return (
              <rect
                key={day.date}
                x={x}
                y={day.revenuePaise > 0 ? Math.min(y, 156) : 158}
                width={14}
                height={day.revenuePaise > 0 ? Math.max(barHeight, 4) : 2}
                rx={3}
                fill={day.revenuePaise > 0 ? 'var(--accent)' : 'var(--border)'}
              >
                <title>
                  {day.date}: {formatPaise(day.revenuePaise)} ({day.orders}{' '}
                  {day.orders === 1 ? 'order' : 'orders'})
                </title>
              </rect>
            );
          })}
        </svg>

        <table className="sr-only">
          <caption>Daily revenue for the last 30 days</caption>
          <thead>
            <tr>
              <th>Date</th>
              <th>Orders</th>
              <th>Revenue</th>
            </tr>
          </thead>
          <tbody>
            {stats.daily.map((day) => (
              <tr key={day.date}>
                <td>{day.date}</td>
                <td>{day.orders}</td>
                <td>{formatPaise(day.revenuePaise)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section aria-labelledby="top-items-heading" className="space-y-4 rounded-card border border-border bg-surface p-6">
        <h2 id="top-items-heading" className="text-lg font-bold">
          Top 5 items
        </h2>
        {stats.topItems.length === 0 ? (
          <p className="text-sm text-muted">No sales recorded in the last 30 days.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border text-xs text-muted">
                <tr>
                  <th className="py-2 pr-3 font-medium">Title</th>
                  <th className="py-2 pr-3 font-medium">Artist</th>
                  <th className="py-2 pr-3 font-medium">Type</th>
                  <th className="py-2 pr-3 text-right font-medium">Units</th>
                  <th className="py-2 text-right font-medium">Revenue</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {stats.topItems.map((item) => (
                  <tr key={`${item.itemType}:${item.itemId}`}>
                    <td className="py-2.5 pr-3 font-medium">{item.title}</td>
                    <td className="py-2.5 pr-3 text-muted">{item.artistName}</td>
                    <td className="py-2.5 pr-3 text-xs text-muted">{item.itemType}</td>
                    <td className="py-2.5 pr-3 text-right">{item.units}</td>
                    <td className="py-2.5 text-right font-semibold">
                      <PriceTag paise={item.revenuePaise} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
