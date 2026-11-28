import { useQuery } from '@tanstack/react-query';
import clsx from 'clsx';
import { Check, Heart, Music, Play, ShoppingBag } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { EmptyState } from '../components/states/EmptyState';
import { ErrorState } from '../components/states/ErrorState';
import { Skeleton } from '../components/states/Skeleton';
import { TrackRow } from '../components/TrackRow';
import { Button } from '../components/ui/Button';
import { PriceTag } from '../components/ui/PriceTag';
import { useCart } from '../hooks/useCart';
import { useWishlist } from '../hooks/useWishlist';
import { apiFetch } from '../lib/api';
import { formatDuration } from '../lib/format';
import type { AlbumDetailDTO, TrackDTO } from '../lib/types';
import { useCartStore } from '../store/cart';
import { usePlayer } from '../store/player';

export function TrackPage() {
  const { id } = useParams<{ id: string }>();
  const { addItem, isInCart, isAdding } = useCart();
  const { toggle: toggleWishlist } = useWishlist();
  const openDrawer = useCartStore((s) => s.openDrawer);
  const currentTrackId = usePlayer((s) =>
    s.index >= 0 && s.index < s.queue.length ? s.queue[s.index].id : null,
  );
  const isPlaying = usePlayer((s) => s.isPlaying);
  const play = usePlayer((s) => s.play);
  const toggle = usePlayer((s) => s.toggle);

  const trackQuery = useQuery({
    queryKey: ['track', id],
    enabled: Boolean(id),
    queryFn: () => apiFetch<TrackDTO>(`/tracks/${id}`),
  });

  const albumId = trackQuery.data?.album.id;

  const albumQuery = useQuery({
    queryKey: ['album', albumId],
    enabled: Boolean(albumId),
    queryFn: () => apiFetch<AlbumDetailDTO>(`/albums/${albumId}`),
  });

  if (trackQuery.isLoading) {
    return (
      <div className="space-y-6">
        <div className="flex flex-col gap-6 sm:flex-row">
          <Skeleton className="aspect-square w-52 shrink-0" />
          <div className="flex-1 space-y-3">
            <Skeleton className="h-8 w-1/2" />
            <Skeleton className="h-4 w-1/3" />
            <Skeleton className="h-10 w-32" />
          </div>
        </div>
      </div>
    );
  }

  if (trackQuery.isError) {
    return (
      <ErrorState
        message="Could not load this track."
        onRetry={() => void trackQuery.refetch()}
      />
    );
  }

  const track = trackQuery.data;
  if (!track) {
    return (
      <EmptyState
        icon={<Music className="h-8 w-8" aria-hidden="true" />}
        title="Track not found"
      />
    );
  }

  const siblingTracks = (albumQuery.data?.tracks ?? []).filter((t) => t.id !== track.id);

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-6 rounded-card border border-border bg-surface p-6 sm:flex-row sm:items-end">
        <Link
          to={`/album/${track.album.id}`}
          className="aspect-square w-52 shrink-0 overflow-hidden rounded-card bg-bg"
        >
          <img
            src={track.album.coverUrl}
            alt={`Cover of ${track.album.title} by ${track.artist.name}`}
            className="h-full w-full object-cover"
          />
        </Link>

        <div className="min-w-0 flex-1 space-y-3">
          <span className="inline-block rounded-full border border-border px-3 py-1 text-xs font-medium text-muted">
            {track.genre} · {formatDuration(track.durationSec)}
          </span>
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
            {track.title}
          </h1>
          <p className="text-sm text-muted">
            by{' '}
            <Link
              to={`/artist/${track.artist.id}`}
              className="font-medium text-text hover:text-accent hover:underline"
            >
              {track.artist.name}
            </Link>{' '}
            · from{' '}
            <Link to={`/album/${track.album.id}`} className="font-medium text-accent hover:underline">
              {track.album.title}
            </Link>
          </p>
          <div className="flex flex-wrap items-center gap-3 pt-2">
            <PriceTag paise={track.pricePaise} className="text-xl font-bold text-text" />
            <Button
              disabled={!track.previewUrl}
              onClick={() => {
                if (currentTrackId === track.id) {
                  toggle();
                } else {
                  play(track, albumQuery.data?.tracks ?? [track]);
                }
              }}
            >
              <Play className="h-4 w-4" aria-hidden="true" />
              {currentTrackId === track.id && isPlaying ? 'Pause preview' : 'Play preview'}
            </Button>
            {track.owned ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-success/15 px-3 py-1.5 text-sm font-medium text-success">
                <Check className="h-4 w-4" aria-hidden="true" />
                Owned
              </span>
            ) : isInCart('TRACK', track.id) ? (
              <Button variant="secondary" onClick={openDrawer}>
                <Check className="h-4 w-4 text-accent" aria-hidden="true" />
                In cart
              </Button>
            ) : (
              <Button
                variant="secondary"
                loading={isAdding}
                onClick={() => addItem('TRACK', track.id)}
              >
                <ShoppingBag className="h-4 w-4" aria-hidden="true" />
                Add to cart
              </Button>
            )}
            <Button
              variant="secondary"
              onClick={() => toggleWishlist('TRACK', track.id, track.inWishlist)}
              aria-label={
                track.inWishlist ? 'Remove track from wishlist' : 'Add track to wishlist'
              }
              aria-pressed={track.inWishlist}
            >
              <Heart
                className={clsx('h-4 w-4', track.inWishlist && 'fill-current text-danger')}
                aria-hidden="true"
              />
            </Button>
          </div>
        </div>
      </div>

      <section aria-labelledby="more-from-album-heading" className="space-y-3">
        <h2 id="more-from-album-heading" className="text-lg font-semibold">
          More from this album
        </h2>
        {albumQuery.isLoading ? (
          <div className="space-y-2">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-14 w-full" />
            ))}
          </div>
        ) : siblingTracks.length > 0 ? (
          <div className="space-y-2">
            {siblingTracks.map((t) => {
              const isCurrent = currentTrackId === t.id;
              return (
                <TrackRow
                  key={t.id}
                  track={t}
                  isCurrent={isCurrent}
                  isPlaying={isCurrent && isPlaying}
                  onPlay={() =>
                    isCurrent ? toggle() : play(t, albumQuery.data?.tracks ?? siblingTracks)
                  }
                />
              );
            })}
          </div>
        ) : (
          <EmptyState
            icon={<Music className="h-7 w-7" aria-hidden="true" />}
            title="No other tracks in this album"
          />
        )}
      </section>
    </div>
  );
}
