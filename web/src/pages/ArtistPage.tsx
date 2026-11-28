import { useQuery } from '@tanstack/react-query';
import { Disc3, User } from 'lucide-react';
import { useParams } from 'react-router-dom';
import { AlbumGrid } from '../components/cards/AlbumGrid';
import { EmptyState } from '../components/states/EmptyState';
import { ErrorState } from '../components/states/ErrorState';
import { Skeleton } from '../components/states/Skeleton';
import { TrackRow } from '../components/TrackRow';
import { apiFetch } from '../lib/api';
import type { ArtistDetailDTO } from '../lib/types';
import { usePlayer } from '../store/player';

export function ArtistPage() {
  const { id } = useParams<{ id: string }>();
  const currentTrackId = usePlayer((s) =>
    s.index >= 0 && s.index < s.queue.length ? s.queue[s.index].id : null,
  );
  const isPlaying = usePlayer((s) => s.isPlaying);
  const play = usePlayer((s) => s.play);
  const toggle = usePlayer((s) => s.toggle);

  const artistQuery = useQuery({
    queryKey: ['artist', id],
    enabled: Boolean(id),
    queryFn: () => apiFetch<ArtistDetailDTO>(`/artists/${id}`),
  });

  if (artistQuery.isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-48 w-full" />
      </div>
    );
  }

  if (artistQuery.isError || !artistQuery.data) {
    return (
      <ErrorState
        message="Could not load artist details."
        onRetry={() => void artistQuery.refetch()}
      />
    );
  }

  const { artist, albums, popularTracks } = artistQuery.data;

  return (
    <div className="space-y-10">
      <section className="rounded-card border border-border bg-surface p-6">
        <div className="flex items-start gap-4">
          <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-accent/15 text-accent">
            <User className="h-8 w-8" aria-hidden="true" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{artist.name}</h1>
            {artist.bio && <p className="mt-2 max-w-2xl text-sm text-muted">{artist.bio}</p>}
          </div>
        </div>
      </section>

      <section aria-labelledby="artist-albums-heading" className="space-y-4">
        <h2 id="artist-albums-heading" className="text-xl font-bold tracking-tight">
          Albums
        </h2>
        {albums.length > 0 ? (
          <AlbumGrid albums={albums} />
        ) : (
          <EmptyState
            icon={<Disc3 className="h-8 w-8" aria-hidden="true" />}
            title="No albums yet"
          />
        )}
      </section>

      <section aria-labelledby="artist-tracks-heading" className="space-y-4">
        <h2 id="artist-tracks-heading" className="text-xl font-bold tracking-tight">
          Popular tracks
        </h2>
        {popularTracks.length > 0 ? (
          <div className="space-y-2">
            {popularTracks.map((track) => {
              const isCurrent = currentTrackId === track.id;
              return (
                <TrackRow
                  key={track.id}
                  track={track}
                  showCover
                  isCurrent={isCurrent}
                  isPlaying={isCurrent && isPlaying}
                  onPlay={() => (isCurrent ? toggle() : play(track, popularTracks))}
                />
              );
            })}
          </div>
        ) : (
          <EmptyState
            icon={<Disc3 className="h-8 w-8" aria-hidden="true" />}
            title="No tracks yet"
          />
        )}
      </section>
    </div>
  );
}
