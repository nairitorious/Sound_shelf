import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, Library as LibraryIcon } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { EmptyState } from '../components/states/EmptyState';
import { ErrorState } from '../components/states/ErrorState';
import { Skeleton } from '../components/states/Skeleton';
import { Button } from '../components/ui/Button';
import { ApiError, apiFetch } from '../lib/api';
import { formatDuration } from '../lib/format';
import type { DownloadResponseDTO, LibraryItemDTO } from '../lib/types';
import { useToast } from '../store/toast';

interface AlbumGroup {
  albumId: string;
  albumTitle: string;
  coverUrl: string;
  artistName: string;
  items: LibraryItemDTO[];
}

export function LibraryPage() {
  const qc = useQueryClient();
  const pushToast = useToast((s) => s.push);
  const [downloadingAllAlbumId, setDownloadingAllAlbumId] = useState<string | null>(null);
  const [downloadingTrackId, setDownloadingTrackId] = useState<string | null>(null);

  const libraryQuery = useQuery({
    queryKey: ['library'],
    queryFn: () => apiFetch<{ items: LibraryItemDTO[] }>('/library'),
  });

  const downloadMutation = useMutation({
    mutationFn: (trackId: string) =>
      apiFetch<DownloadResponseDTO>(`/library/${trackId}/download`, {
        method: 'POST',
      }),
    onSuccess: (data, trackId) => {
      qc.setQueryData<{ items: LibraryItemDTO[] }>(['library'], (prev) => {
        if (!prev) return prev;
        return {
          items: prev.items.map((item) =>
            item.track.id === trackId
              ? {
                  ...item,
                  downloadsUsed: item.downloadsUsed + 1,
                  downloadsRemaining: data.downloadsRemaining,
                }
              : item,
          ),
        };
      });
    },
  });

  const triggerDownload = async (trackId: string) => {
    setDownloadingTrackId(trackId);
    try {
      const res = await downloadMutation.mutateAsync(trackId);
      window.location.href = res.url;
    } catch (err) {
      pushToast(
        err instanceof ApiError ? err.message : 'Download failed',
        'error',
      );
    } finally {
      setDownloadingTrackId(null);
    }
  };

  const handleDownloadAll = async (group: AlbumGroup) => {
    const eligible = group.items.filter((i) => i.downloadsRemaining > 0);
    if (eligible.length === 0) return;
    setDownloadingAllAlbumId(group.albumId);
    try {
      for (let idx = 0; idx < eligible.length; idx++) {
        await triggerDownload(eligible[idx].track.id);
        if (idx < eligible.length - 1) {
          await new Promise((resolve) => setTimeout(resolve, 500));
        }
      }
    } finally {
      setDownloadingAllAlbumId(null);
    }
  };

  if (libraryQuery.isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-44" />
        <Skeleton className="h-36 w-full" />
        <Skeleton className="h-36 w-full" />
      </div>
    );
  }

  if (libraryQuery.isError) {
    return (
      <ErrorState
        message="Could not load your library."
        onRetry={() => void libraryQuery.refetch()}
      />
    );
  }

  const items = libraryQuery.data?.items ?? [];
  const groupsMap = new Map<string, AlbumGroup>();
  for (const item of items) {
    const aid = item.track.album.id;
    let group = groupsMap.get(aid);
    if (!group) {
      group = {
        albumId: aid,
        albumTitle: item.track.album.title,
        coverUrl: item.track.album.coverUrl,
        artistName: item.track.artist.name,
        items: [],
      };
      groupsMap.set(aid, group);
    }
    group.items.push(item);
  }
  const groups = Array.from(groupsMap.values());
  for (const g of groups) {
    g.items.sort((a, b) => a.track.trackNo - b.track.trackNo);
  }

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold tracking-tight">My Library</h1>

      {groups.length === 0 ? (
        <EmptyState
          icon={<LibraryIcon className="h-8 w-8" aria-hidden="true" />}
          title="Your library is empty"
          description="Purchased tracks and albums will appear here ready for MP3 download."
          action={
            <Link
              to="/"
              className="rounded-btn bg-accent px-4 py-2 text-sm font-medium text-accent-fg hover:opacity-90"
            >
              Discover music
            </Link>
          }
        />
      ) : (
        <div className="space-y-6">
          {groups.map((group) => {
            const hasRemaining = group.items.some((i) => i.downloadsRemaining > 0);
            return (
              <section
                key={group.albumId}
                className="overflow-hidden rounded-card border border-border bg-surface"
              >
                <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border p-4">
                  <div className="flex items-center gap-3 min-w-0">
                    <Link
                      to={`/album/${group.albumId}`}
                      className="h-14 w-14 shrink-0 overflow-hidden rounded bg-bg"
                    >
                      <img
                        src={group.coverUrl}
                        alt={`Cover of ${group.albumTitle} by ${group.artistName}`}
                        className="h-full w-full object-cover"
                      />
                    </Link>
                    <div className="min-w-0">
                      <Link
                        to={`/album/${group.albumId}`}
                        className="block truncate text-base font-bold hover:underline"
                      >
                        {group.albumTitle}
                      </Link>
                      <p className="truncate text-xs text-muted">{group.artistName}</p>
                    </div>
                  </div>
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={!hasRemaining || downloadingAllAlbumId !== null}
                    loading={downloadingAllAlbumId === group.albumId}
                    onClick={() => void handleDownloadAll(group)}
                  >
                    <Download className="h-4 w-4" aria-hidden="true" />
                    Download all
                  </Button>
                </div>

                <ul className="divide-y divide-border">
                  {group.items.map((item) => {
                    const exhausted = item.downloadsRemaining <= 0;
                    return (
                      <li
                        key={item.track.id}
                        className="flex items-center justify-between gap-3 px-4 py-3 text-sm"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <span className="w-6 shrink-0 text-center text-xs text-muted">
                            {item.track.trackNo}
                          </span>
                          <div className="min-w-0">
                            <Link
                              to={`/track/${item.track.id}`}
                              className="block truncate font-medium hover:underline"
                            >
                              {item.track.title}
                            </Link>
                            <p className="text-xs text-muted">
                              {formatDuration(item.track.durationSec)} ·{' '}
                              {item.downloadsRemaining} downloads left
                            </p>
                          </div>
                        </div>

                        <Button
                          size="sm"
                          variant="secondary"
                          disabled={exhausted || downloadingAllAlbumId !== null}
                          loading={downloadingTrackId === item.track.id}
                          title={exhausted ? 'Download limit reached' : undefined}
                          onClick={() => void triggerDownload(item.track.id)}
                          aria-label={`Download ${item.track.title}`}
                        >
                          <Download className="h-4 w-4" aria-hidden="true" />
                          Download
                        </Button>
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
