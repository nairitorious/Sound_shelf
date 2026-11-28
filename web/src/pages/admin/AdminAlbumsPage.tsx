import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { EmptyState } from '../../components/states/EmptyState';
import { ErrorState } from '../../components/states/ErrorState';
import { Skeleton } from '../../components/states/Skeleton';
import { Button } from '../../components/ui/Button';
import { PriceTag } from '../../components/ui/PriceTag';
import { ApiError, apiFetch } from '../../lib/api';
import type { AlbumSummaryDTO, Paged } from '../../lib/types';
import { useToast } from '../../store/toast';

export function AdminNav({ active }: { active: 'dashboard' | 'albums' | 'new' }) {
  const linkClass = (tab: string) =>
    `rounded-btn px-3 py-1.5 text-sm font-medium transition-colors ${
      active === tab
        ? 'bg-accent text-accent-fg'
        : 'border border-border bg-surface text-text hover:border-accent/60'
    }`;

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
      <div className="flex flex-wrap items-center gap-2">
        <Link to="/admin" className={linkClass('dashboard')}>
          Dashboard
        </Link>
        <Link to="/admin/albums" className={linkClass('albums')}>
          Albums
        </Link>
        <Link to="/admin/albums/new" className={linkClass('new')}>
          <span className="inline-flex items-center gap-1">
            <Plus className="h-4 w-4" aria-hidden="true" />
            New album
          </span>
        </Link>
      </div>
    </div>
  );
}

export function AdminAlbumsPage() {
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [confirmDelete, setConfirmDelete] = useState<AlbumSummaryDTO | null>(null);
  const qc = useQueryClient();
  const pushToast = useToast((s) => s.push);

  const albumsQuery = useQuery({
    queryKey: ['admin', 'albums', { q: q.trim(), page }],
    queryFn: () => {
      const params = new URLSearchParams({ page: String(page), limit: '20' });
      if (q.trim()) params.set('q', q.trim());
      return apiFetch<Paged<AlbumSummaryDTO>>(`/admin/albums?${params.toString()}`);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (albumId: string) =>
      apiFetch<void>(`/admin/albums/${albumId}`, { method: 'DELETE' }),
    onSuccess: () => {
      setConfirmDelete(null);
      pushToast('Album deleted', 'success');
      void qc.invalidateQueries({ queryKey: ['admin', 'albums'] });
      void qc.invalidateQueries({ queryKey: ['albums'] });
    },
    onError: (err) => {
      setConfirmDelete(null);
      pushToast(err instanceof ApiError ? err.message : 'Delete failed', 'error');
    },
  });

  const data = albumsQuery.data;
  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.limit)) : 1;

  return (
    <div className="space-y-6">
      <AdminNav active="albums" />

      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-bold tracking-tight">Manage Albums</h1>
        <div className="relative w-full sm:w-64">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
            aria-hidden="true"
          />
          <input
            type="search"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(1);
            }}
            placeholder="Filter by title..."
            aria-label="Filter albums by title"
            className="w-full rounded-btn border border-border bg-surface py-1.5 pl-9 pr-3 text-sm text-text placeholder:text-muted focus:border-accent focus:outline-none"
          />
        </div>
      </div>

      {albumsQuery.isLoading ? (
        <div className="space-y-2">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-14 w-full" />
          ))}
        </div>
      ) : albumsQuery.isError ? (
        <ErrorState
          message="Could not load admin albums."
          onRetry={() => void albumsQuery.refetch()}
        />
      ) : !data || data.items.length === 0 ? (
        <EmptyState
          icon={<Search className="h-8 w-8" aria-hidden="true" />}
          title="No albums found"
        />
      ) : (
        <>
          <div className="overflow-x-auto rounded-card border border-border bg-surface">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border text-xs text-muted">
                <tr>
                  <th className="px-4 py-3 font-medium">Album</th>
                  <th className="px-4 py-3 font-medium">Artist</th>
                  <th className="px-4 py-3 font-medium">Genre</th>
                  <th className="px-4 py-3 font-medium">Tracks</th>
                  <th className="px-4 py-3 font-medium">Price</th>
                  <th className="px-4 py-3 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {data.items.map((album) => (
                  <tr key={album.id}>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <img
                          src={album.coverUrl}
                          alt={`Cover of ${album.title} by ${album.artist.name}`}
                          className="h-10 w-10 shrink-0 rounded object-cover"
                        />
                        <span className="font-medium">{album.title}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-muted">{album.artist.name}</td>
                    <td className="px-4 py-3 text-muted">{album.genre}</td>
                    <td className="px-4 py-3 text-muted">{album.trackCount}</td>
                    <td className="px-4 py-3 font-semibold">
                      <PriceTag paise={album.pricePaise} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-2">
                        <Link
                          to={`/admin/albums/${album.id}`}
                          aria-label={`Edit ${album.title}`}
                          className="rounded-btn border border-border bg-bg p-1.5 text-text hover:border-accent/60"
                        >
                          <Pencil className="h-4 w-4" aria-hidden="true" />
                        </Link>
                        <button
                          type="button"
                          onClick={() => setConfirmDelete(album)}
                          aria-label={`Delete ${album.title}`}
                          className="rounded-btn border border-border bg-bg p-1.5 text-muted hover:text-danger"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-between">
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

      {confirmDelete && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Confirm delete album"
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-4"
        >
          <div className="w-full max-w-md space-y-4 rounded-card border border-border bg-surface p-6 shadow-xl">
            <h2 className="text-lg font-bold">Delete “{confirmDelete.title}”?</h2>
            <p className="text-sm text-muted">
              This will permanently remove the album, its tracks, and its media files if no tracks have been purchased.
            </p>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setConfirmDelete(null)}>
                Cancel
              </Button>
              <Button
                variant="danger"
                loading={deleteMutation.isPending}
                onClick={() => deleteMutation.mutate(confirmDelete.id)}
              >
                Delete
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
