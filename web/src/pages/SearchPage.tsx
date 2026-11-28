import { useQuery } from '@tanstack/react-query';
import clsx from 'clsx';
import { Search as SearchIcon } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AlbumGrid } from '../components/cards/AlbumGrid';
import { GenrePills } from '../components/GenrePills';
import { EmptyState } from '../components/states/EmptyState';
import { ErrorState } from '../components/states/ErrorState';
import { Skeleton } from '../components/states/Skeleton';
import { TrackRow } from '../components/TrackRow';
import { apiFetch } from '../lib/api';
import type { AlbumSummaryDTO, ArtistDTO, Paged, SearchResponseDTO, TrackDTO } from '../lib/types';
import { usePlayer } from '../store/player';

type SearchTab = 'tracks' | 'albums' | 'artists';

function toPaise(rupeesStr: string): number | undefined {
  const trimmed = rupeesStr.trim();
  if (!trimmed) return undefined;
  const num = Number(trimmed);
  if (!Number.isFinite(num) || num < 0) return undefined;
  return Math.round(num * 100);
}

export function SearchPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const currentTrackId = usePlayer((s) =>
    s.index >= 0 && s.index < s.queue.length ? s.queue[s.index].id : null,
  );
  const isPlaying = usePlayer((s) => s.isPlaying);
  const play = usePlayer((s) => s.play);
  const toggle = usePlayer((s) => s.toggle);

  const urlQ = searchParams.get('q') ?? '';
  const urlGenre = searchParams.get('genre') ?? '';
  const urlMinPrice = searchParams.get('minPrice') ?? '';
  const urlMaxPrice = searchParams.get('maxPrice') ?? '';
  const rawTab = searchParams.get('tab');
  const activeTab: SearchTab =
    rawTab === 'albums' || rawTab === 'artists' ? rawTab : 'tracks';

  const [inputValue, setInputValue] = useState(urlQ);

  useEffect(() => {
    setInputValue(urlQ);
  }, [urlQ]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const next = new URLSearchParams(searchParams);
      const trimmed = inputValue.trim();
      if (trimmed === (searchParams.get('q') ?? '')) return;
      if (trimmed) {
        next.set('q', trimmed);
      } else {
        next.delete('q');
      }
      setSearchParams(next, { replace: true });
    }, 300);

    return () => window.clearTimeout(timer);
  }, [inputValue, searchParams, setSearchParams]);

  const updateParam = (key: string, value: string) => {
    const next = new URLSearchParams(searchParams);
    if (value.trim()) {
      next.set(key, value.trim());
    } else {
      next.delete(key);
    }
    setSearchParams(next, { replace: true });
  };

  const minPaise = toPaise(urlMinPrice);
  const maxPaise = toPaise(urlMaxPrice);
  const invalidPriceRange =
    minPaise !== undefined && maxPaise !== undefined && minPaise > maxPaise;

  const trimmedQ = urlQ.trim();
  const hasQuery = trimmedQ.length > 0;
  const hasFilters = Boolean(urlGenre || minPaise !== undefined || maxPaise !== undefined);

  const genresQuery = useQuery({
    queryKey: ['genres'],
    queryFn: () => apiFetch<{ items: string[] }>('/genres'),
  });

  const searchQuery = useQuery({
    queryKey: [
      'search',
      { q: trimmedQ, genre: urlGenre, minPaise, maxPaise },
    ],
    enabled: hasQuery && !invalidPriceRange,
    queryFn: () => {
      const params = new URLSearchParams({ q: trimmedQ, limit: '20' });
      if (urlGenre) params.set('genre', urlGenre);
      if (minPaise !== undefined) params.set('minPrice', String(minPaise));
      if (maxPaise !== undefined) params.set('maxPrice', String(maxPaise));
      return apiFetch<SearchResponseDTO>(`/search?${params.toString()}`);
    },
  });

  // Support browsing by genre/price filter when query string q is empty
  const browseQuery = useQuery({
    queryKey: ['browse', { genre: urlGenre, minPaise, maxPaise }],
    enabled: !hasQuery && hasFilters && !invalidPriceRange,
    queryFn: async () => {
      const albumParams = new URLSearchParams({ limit: '24', sort: 'newest' });
      const trackParams = new URLSearchParams({ limit: '24', sort: 'newest' });
      if (urlGenre) {
        albumParams.set('genre', urlGenre);
        trackParams.set('genre', urlGenre);
      }
      if (minPaise !== undefined) trackParams.set('minPrice', String(minPaise));
      if (maxPaise !== undefined) trackParams.set('maxPrice', String(maxPaise));

      const [albumsRes, tracksRes] = await Promise.all([
        minPaise === undefined && maxPaise === undefined
          ? apiFetch<Paged<AlbumSummaryDTO>>(`/albums?${albumParams.toString()}`)
          : Promise.resolve({ items: [] as AlbumSummaryDTO[], page: 1, limit: 24, total: 0 }),
        apiFetch<Paged<TrackDTO>>(`/tracks?${trackParams.toString()}`),
      ]);

      return {
        tracks: tracksRes.items,
        albums: albumsRes.items,
        artists: [] as ArtistDTO[],
      };
    },
  });

  const activeData = hasQuery ? searchQuery.data : browseQuery.data;
  const isLoading = hasQuery ? searchQuery.isLoading : browseQuery.isLoading;
  const isError = hasQuery ? searchQuery.isError : browseQuery.isError;
  const refetch = hasQuery ? searchQuery.refetch : browseQuery.refetch;

  const tracks = activeData?.tracks ?? [];
  const albums = activeData?.albums ?? [];
  const artists = activeData?.artists ?? [];

  return (
    <div className="space-y-6">
      <div className="space-y-4">
        <h1 className="text-2xl font-bold tracking-tight">Search &amp; Browse</h1>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="sm:col-span-2">
            <label htmlFor="search-input" className="block text-xs font-medium text-muted">
              Keyword
            </label>
            <div className="relative mt-1">
              <SearchIcon
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
                aria-hidden="true"
              />
              <input
                id="search-input"
                type="search"
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                placeholder="Search by track, album, or artist..."
                className="w-full rounded-btn border border-border bg-surface py-2 pl-9 pr-3 text-sm text-text placeholder:text-muted focus:border-accent focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label htmlFor="genre-filter" className="block text-xs font-medium text-muted">
              Genre
            </label>
            <select
              id="genre-filter"
              value={urlGenre}
              onChange={(e) => updateParam('genre', e.target.value)}
              className="mt-1 w-full rounded-btn border border-border bg-surface px-3 py-2 text-sm text-text focus:border-accent focus:outline-none"
            >
              <option value="">All genres</option>
              {(genresQuery.data?.items ?? []).map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label htmlFor="min-price" className="block text-xs font-medium text-muted">
                Min (₹)
              </label>
              <input
                id="min-price"
                type="number"
                min={0}
                value={urlMinPrice}
                onChange={(e) => updateParam('minPrice', e.target.value)}
                placeholder="0"
                className="mt-1 w-full rounded-btn border border-border bg-surface px-3 py-2 text-sm text-text placeholder:text-muted focus:border-accent focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="max-price" className="block text-xs font-medium text-muted">
                Max (₹)
              </label>
              <input
                id="max-price"
                type="number"
                min={0}
                value={urlMaxPrice}
                onChange={(e) => updateParam('maxPrice', e.target.value)}
                placeholder="Any"
                className="mt-1 w-full rounded-btn border border-border bg-surface px-3 py-2 text-sm text-text placeholder:text-muted focus:border-accent focus:outline-none"
              />
            </div>
          </div>
        </div>

        {invalidPriceRange && (
          <p role="alert" className="text-sm text-danger">
            Minimum price cannot be greater than maximum price.
          </p>
        )}
      </div>

      {!hasQuery && !hasFilters ? (
        <div className="space-y-3 rounded-card border border-border bg-surface p-6">
          <h2 className="text-base font-semibold">Pick a genre to explore</h2>
          <GenrePills genres={genresQuery.data?.items ?? []} activeGenre={urlGenre} />
        </div>
      ) : isLoading ? (
        <div className="space-y-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-14 w-full" />
          ))}
        </div>
      ) : isError ? (
        <ErrorState
          message="Search failed. Please try again."
          onRetry={() => void refetch()}
        />
      ) : tracks.length === 0 && albums.length === 0 && artists.length === 0 ? (
        <EmptyState
          icon={<SearchIcon className="h-8 w-8" aria-hidden="true" />}
          title={hasQuery ? `No matches for “${trimmedQ}”` : 'No matching items'}
          description="Try adjusting your keywords, genre, or price filters."
        />
      ) : (
        <div className="space-y-5">
          <div role="tablist" aria-label="Search result categories" className="flex flex-wrap gap-2 border-b border-border pb-3">
            {(
              [
                { id: 'tracks', label: 'Tracks', count: tracks.length },
                { id: 'albums', label: 'Albums', count: albums.length },
                { id: 'artists', label: 'Artists', count: artists.length },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={activeTab === tab.id}
                onClick={() => updateParam('tab', tab.id)}
                className={clsx(
                  'rounded-full px-4 py-1.5 text-sm font-medium transition-colors',
                  activeTab === tab.id
                    ? 'bg-accent text-accent-fg'
                    : 'border border-border bg-surface text-muted hover:text-text',
                )}
              >
                {tab.label} ({tab.count})
              </button>
            ))}
          </div>

          {activeTab === 'tracks' && (
            tracks.length > 0 ? (
              <div className="space-y-2">
                {tracks.map((track) => {
                  const isCurrent = currentTrackId === track.id;
                  return (
                    <TrackRow
                      key={track.id}
                      track={track}
                      showCover
                      isCurrent={isCurrent}
                      isPlaying={isCurrent && isPlaying}
                      onPlay={() => (isCurrent ? toggle() : play(track, tracks))}
                    />
                  );
                })}
              </div>
            ) : (
              <EmptyState
                icon={<SearchIcon className="h-7 w-7" aria-hidden="true" />}
                title="No matching tracks"
              />
            )
          )}

          {activeTab === 'albums' && (
            albums.length > 0 ? (
              <AlbumGrid albums={albums} />
            ) : (
              <EmptyState
                icon={<SearchIcon className="h-7 w-7" aria-hidden="true" />}
                title="No matching albums"
              />
            )
          )}

          {activeTab === 'artists' && (
            artists.length > 0 ? (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {artists.map((artist) => (
                  <Link
                    key={artist.id}
                    to={`/artist/${artist.id}`}
                    className="rounded-card border border-border bg-surface p-4 transition-colors hover:border-accent/60"
                  >
                    <h3 className="text-base font-semibold text-text hover:text-accent">
                      {artist.name}
                    </h3>
                    {artist.bio && (
                      <p className="mt-1 line-clamp-2 text-sm text-muted">{artist.bio}</p>
                    )}
                  </Link>
                ))}
              </div>
            ) : (
              <EmptyState
                icon={<SearchIcon className="h-7 w-7" aria-hidden="true" />}
                title="No matching artists"
              />
            )
          )}
        </div>
      )}
    </div>
  );
}
