import { useQuery } from '@tanstack/react-query';
import { Music } from 'lucide-react';
import { Link } from 'react-router-dom';
import { AlbumGrid } from '../components/cards/AlbumGrid';
import { GenrePills } from '../components/GenrePills';
import { EmptyState } from '../components/states/EmptyState';
import { ErrorState } from '../components/states/ErrorState';
import { Skeleton } from '../components/states/Skeleton';
import { TrackRow } from '../components/TrackRow';
import { PriceTag } from '../components/ui/PriceTag';
import { apiFetch } from '../lib/api';
import type { AlbumSummaryDTO, Paged, TrackDTO } from '../lib/types';
import { usePlayer } from '../store/player';

function GridSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="space-y-2">
          <Skeleton className="aspect-square w-full" />
          <Skeleton className="h-4 w-3/4" />
          <Skeleton className="h-3 w-1/2" />
        </div>
      ))}
    </div>
  );
}

export function HomePage() {
  const currentTrackId = usePlayer((s) =>
    s.index >= 0 && s.index < s.queue.length ? s.queue[s.index].id : null,
  );
  const isPlaying = usePlayer((s) => s.isPlaying);
  const play = usePlayer((s) => s.play);
  const toggle = usePlayer((s) => s.toggle);

  const featuredQuery = useQuery({
    queryKey: ['albums', { featured: true, limit: 6 }],
    queryFn: () => apiFetch<Paged<AlbumSummaryDTO>>('/albums?featured=true&limit=6'),
  });

  const newestQuery = useQuery({
    queryKey: ['albums', { sort: 'newest', limit: 12 }],
    queryFn: () => apiFetch<Paged<AlbumSummaryDTO>>('/albums?sort=newest&limit=12'),
  });

  const genresQuery = useQuery({
    queryKey: ['genres'],
    queryFn: () => apiFetch<{ items: string[] }>('/genres'),
  });

  const freshTracksQuery = useQuery({
    queryKey: ['tracks', { sort: 'newest', limit: 8 }],
    queryFn: () => apiFetch<Paged<TrackDTO>>('/tracks?sort=newest&limit=8'),
  });

  const heroAlbum = featuredQuery.data?.items[0];

  return (
    <div className="space-y-10">
      {/* Hero Banner */}
      <section aria-label="Featured release">
        {featuredQuery.isLoading ? (
          <Skeleton className="h-64 w-full" />
        ) : featuredQuery.isError ? (
          <ErrorState
            message="Could not load featured albums."
            onRetry={() => void featuredQuery.refetch()}
          />
        ) : heroAlbum ? (
          <div className="flex flex-col gap-6 rounded-card border border-border bg-surface p-6 sm:flex-row sm:items-center">
            <div className="aspect-square w-44 shrink-0 overflow-hidden rounded-card bg-bg sm:w-52">
              <img
                src={heroAlbum.coverUrl}
                alt={`Cover of ${heroAlbum.title} by ${heroAlbum.artist.name}`}
                className="h-full w-full object-cover"
              />
            </div>
            <div className="min-w-0 flex-1 space-y-3">
              <span className="inline-block rounded-full border border-accent/40 bg-accent/15 px-3 py-1 text-xs font-semibold text-accent">
                Featured release · {heroAlbum.genre}
              </span>
              <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
                {heroAlbum.title}
              </h1>
              <p className="text-sm text-muted">
                by{' '}
                <Link
                  to={`/artist/${heroAlbum.artist.id}`}
                  className="font-medium text-text hover:text-accent hover:underline"
                >
                  {heroAlbum.artist.name}
                </Link>{' '}
                · {heroAlbum.trackCount} tracks · <PriceTag paise={heroAlbum.pricePaise} />
              </p>
              <div className="pt-1">
                <Link
                  to={`/album/${heroAlbum.id}`}
                  className="inline-flex items-center rounded-btn bg-accent px-5 py-2.5 text-sm font-semibold text-accent-fg hover:opacity-90"
                >
                  View album
                </Link>
              </div>
            </div>
          </div>
        ) : (
          <h1 className="text-2xl font-bold">Soundshelf</h1>
        )}
      </section>

      {/* Featured albums */}
      <section aria-labelledby="featured-heading" className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 id="featured-heading" className="text-xl font-bold tracking-tight">
            Featured albums
          </h2>
        </div>
        {featuredQuery.isLoading ? (
          <GridSkeleton count={6} />
        ) : featuredQuery.isError ? (
          <ErrorState
            message="Failed to load featured albums."
            onRetry={() => void featuredQuery.refetch()}
          />
        ) : featuredQuery.data && featuredQuery.data.items.length > 0 ? (
          <AlbumGrid albums={featuredQuery.data.items} />
        ) : (
          <EmptyState
            icon={<Music className="h-8 w-8" aria-hidden="true" />}
            title="No featured albums yet"
          />
        )}
      </section>

      {/* Browse by genre */}
      <section aria-labelledby="genres-heading" className="space-y-4">
        <h2 id="genres-heading" className="text-xl font-bold tracking-tight">
          Browse by genre
        </h2>
        {genresQuery.isLoading ? (
          <div className="flex flex-wrap gap-2">
            {Array.from({ length: 8 }).map((_, i) => (
              <Skeleton key={i} className="h-8 w-20 rounded-full" />
            ))}
          </div>
        ) : genresQuery.isError ? (
          <ErrorState
            message="Failed to load genres."
            onRetry={() => void genresQuery.refetch()}
          />
        ) : (
          <GenrePills genres={genresQuery.data?.items ?? []} />
        )}
      </section>

      {/* New releases */}
      <section aria-labelledby="releases-heading" className="space-y-4">
        <h2 id="releases-heading" className="text-xl font-bold tracking-tight">
          New releases
        </h2>
        {newestQuery.isLoading ? (
          <GridSkeleton count={12} />
        ) : newestQuery.isError ? (
          <ErrorState
            message="Failed to load new releases."
            onRetry={() => void newestQuery.refetch()}
          />
        ) : newestQuery.data && newestQuery.data.items.length > 0 ? (
          <AlbumGrid albums={newestQuery.data.items} />
        ) : (
          <EmptyState
            icon={<Music className="h-8 w-8" aria-hidden="true" />}
            title="No albums found"
          />
        )}
      </section>

      {/* Fresh tracks */}
      <section aria-labelledby="tracks-heading" className="space-y-4">
        <h2 id="tracks-heading" className="text-xl font-bold tracking-tight">
          Fresh tracks
        </h2>
        {freshTracksQuery.isLoading ? (
          <div className="space-y-2">
            {Array.from({ length: 8 }).map((_, i) => (
              <Skeleton key={i} className="h-14 w-full" />
            ))}
          </div>
        ) : freshTracksQuery.isError ? (
          <ErrorState
            message="Failed to load tracks."
            onRetry={() => void freshTracksQuery.refetch()}
          />
        ) : freshTracksQuery.data && freshTracksQuery.data.items.length > 0 ? (
          <div className="space-y-2">
            {freshTracksQuery.data.items.map((track) => {
              const isCurrent = currentTrackId === track.id;
              return (
                <TrackRow
                  key={track.id}
                  track={track}
                  showCover
                  isCurrent={isCurrent}
                  isPlaying={isCurrent && isPlaying}
                  onPlay={() =>
                    isCurrent ? toggle() : play(track, freshTracksQuery.data!.items)
                  }
                />
              );
            })}
          </div>
        ) : (
          <EmptyState
            icon={<Music className="h-8 w-8" aria-hidden="true" />}
            title="No tracks found"
          />
        )}
      </section>
    </div>
  );
}
