import { useQuery } from '@tanstack/react-query';
import clsx from 'clsx';
import { Check, Disc3, Heart, Play, ShoppingBag } from 'lucide-react';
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
import type { AlbumDetailDTO } from '../lib/types';
import { useCartStore } from '../store/cart';
import { usePlayer } from '../store/player';

export function AlbumPage() {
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

  const albumQuery = useQuery({
    queryKey: ['album', id],
    enabled: Boolean(id),
    queryFn: () => apiFetch<AlbumDetailDTO>(`/albums/${id}`),
  });

  if (albumQuery.isLoading) {
    return (
      <div className="space-y-6">
        <div className="flex flex-col gap-6 sm:flex-row">
          <Skeleton className="aspect-square w-56 shrink-0" />
          <div className="flex-1 space-y-3">
            <Skeleton className="h-8 w-2/3" />
            <Skeleton className="h-4 w-1/3" />
            <Skeleton className="h-10 w-36" />
          </div>
        </div>
        <div className="space-y-2">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-14 w-full" />
          ))}
        </div>
      </div>
    );
  }

  if (albumQuery.isError) {
    return (
      <ErrorState
        message="Could not load this album."
        onRetry={() => void albumQuery.refetch()}
      />
    );
  }

  const album = albumQuery.data;
  if (!album) {
    return (
      <EmptyState
        icon={<Disc3 className="h-8 w-8" aria-hidden="true" />}
        title="Album not found"
      />
    );
  }

  const releaseYear = new Date(album.releaseDate).getFullYear();
  const albumOwned = album.trackCount > 0 && album.ownedTrackCount === album.trackCount;
  const albumInCart = isInCart('ALBUM', album.id);

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-6 rounded-card border border-border bg-surface p-6 sm:flex-row sm:items-end">
        <div className="aspect-square w-52 shrink-0 overflow-hidden rounded-card bg-bg sm:w-60">
          <img
            src={album.coverUrl}
            alt={`Cover of ${album.title} by ${album.artist.name}`}
            className="h-full w-full object-cover"
          />
        </div>

        <div className="min-w-0 flex-1 space-y-3">
          <span className="inline-block rounded-full border border-border px-3 py-1 text-xs font-medium text-muted">
            {album.genre} · {releaseYear}
          </span>
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
            {album.title}
          </h1>
          <p className="text-sm text-muted">
            by{' '}
            <Link
              to={`/artist/${album.artist.id}`}
              className="font-medium text-text hover:text-accent hover:underline"
            >
              {album.artist.name}
            </Link>{' '}
            · {album.trackCount} tracks
          </p>
          <div className="flex flex-wrap items-center gap-3 pt-2">
            <PriceTag paise={album.pricePaise} className="text-xl font-bold text-text" />
            <Button
              disabled={album.tracks.length === 0}
              onClick={() => {
                if (album.tracks.length > 0) {
                  play(album.tracks[0], album.tracks);
                }
              }}
            >
              <Play className="h-4 w-4" aria-hidden="true" />
              Play album
            </Button>
            {albumOwned ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-success/15 px-3 py-1.5 text-sm font-medium text-success">
                <Check className="h-4 w-4" aria-hidden="true" />
                Owned
              </span>
            ) : albumInCart ? (
              <Button variant="secondary" onClick={openDrawer}>
                <Check className="h-4 w-4 text-accent" aria-hidden="true" />
                In cart
              </Button>
            ) : (
              <Button
                variant="secondary"
                loading={isAdding}
                onClick={() => addItem('ALBUM', album.id)}
              >
                <ShoppingBag className="h-4 w-4" aria-hidden="true" />
                Add album to cart
              </Button>
            )}
            <Button
              variant="secondary"
              onClick={() => toggleWishlist('ALBUM', album.id, album.inWishlist)}
              aria-label={
                album.inWishlist ? 'Remove album from wishlist' : 'Add album to wishlist'
              }
              aria-pressed={album.inWishlist}
            >
              <Heart
                className={clsx('h-4 w-4', album.inWishlist && 'fill-current text-danger')}
                aria-hidden="true"
              />
            </Button>
          </div>
        </div>
      </div>

      <section aria-labelledby="tracklist-heading" className="space-y-3">
        <h2 id="tracklist-heading" className="text-lg font-semibold">
          Tracks
        </h2>
        {album.tracks.length > 0 ? (
          <div className="space-y-2">
            {album.tracks.map((track) => {
              const isCurrent = currentTrackId === track.id;
              return (
                <TrackRow
                  key={track.id}
                  track={track}
                  isCurrent={isCurrent}
                  isPlaying={isCurrent && isPlaying}
                  onPlay={() => (isCurrent ? toggle() : play(track, album.tracks))}
                />
              );
            })}
          </div>
        ) : (
          <EmptyState
            icon={<Disc3 className="h-8 w-8" aria-hidden="true" />}
            title="No tracks in this album yet"
          />
        )}
      </section>
    </div>
  );
}
