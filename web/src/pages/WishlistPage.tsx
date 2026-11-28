import { useQuery } from '@tanstack/react-query';
import { Heart, ShoppingBag } from 'lucide-react';
import { Link } from 'react-router-dom';
import { AlbumGrid } from '../components/cards/AlbumGrid';
import { EmptyState } from '../components/states/EmptyState';
import { ErrorState } from '../components/states/ErrorState';
import { Skeleton } from '../components/states/Skeleton';
import { TrackRow } from '../components/TrackRow';
import { Button } from '../components/ui/Button';
import { useCart } from '../hooks/useCart';
import { useWishlist } from '../hooks/useWishlist';
import { apiFetch } from '../lib/api';
import type { WishlistResponseDTO } from '../lib/types';
import { usePlayer } from '../store/player';

export function WishlistPage() {
  const { addItem } = useCart();
  const { toggle: toggleWishlist } = useWishlist();
  const currentTrackId = usePlayer((s) =>
    s.index >= 0 && s.index < s.queue.length ? s.queue[s.index].id : null,
  );
  const isPlaying = usePlayer((s) => s.isPlaying);
  const play = usePlayer((s) => s.play);
  const togglePlay = usePlayer((s) => s.toggle);

  const wishlistQuery = useQuery({
    queryKey: ['wishlist'],
    queryFn: () => apiFetch<WishlistResponseDTO>('/wishlist'),
  });

  if (wishlistQuery.isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-40" />
        <Skeleton className="h-32 w-full" />
      </div>
    );
  }

  if (wishlistQuery.isError || !wishlistQuery.data) {
    return (
      <ErrorState
        message="Could not load your wishlist."
        onRetry={() => void wishlistQuery.refetch()}
      />
    );
  }

  const { albums, tracks } = wishlistQuery.data;

  const moveToCart = (itemType: 'TRACK' | 'ALBUM', itemId: string) => {
    addItem(itemType, itemId);
    toggleWishlist(itemType, itemId, true);
  };

  return (
    <div className="space-y-8">
      <h1 className="text-2xl font-bold tracking-tight">Wishlist</h1>

      {albums.length === 0 && tracks.length === 0 ? (
        <EmptyState
          icon={<Heart className="h-8 w-8" aria-hidden="true" />}
          title="Your wishlist is empty"
          description="Tap the heart icon on any album or track to save it for later."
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
          {albums.length > 0 && (
            <section className="space-y-4">
              <h2 className="text-lg font-semibold">Saved albums</h2>
              <AlbumGrid albums={albums} />
              <div className="flex flex-wrap gap-2">
                {albums
                  .filter((a) => !(a.trackCount > 0 && a.ownedTrackCount === a.trackCount))
                  .map((a) => (
                    <Button
                      key={a.id}
                      size="sm"
                      variant="secondary"
                      onClick={() => moveToCart('ALBUM', a.id)}
                    >
                      <ShoppingBag className="h-3.5 w-3.5" aria-hidden="true" />
                      Move “{a.title}” to cart
                    </Button>
                  ))}
              </div>
            </section>
          )}

          {tracks.length > 0 && (
            <section className="space-y-4">
              <h2 className="text-lg font-semibold">Saved tracks</h2>
              <div className="space-y-2">
                {tracks.map((track) => {
                  const isCurrent = currentTrackId === track.id;
                  return (
                    <div key={track.id} className="space-y-1">
                      <TrackRow
                        track={track}
                        showCover
                        isCurrent={isCurrent}
                        isPlaying={isCurrent && isPlaying}
                        onPlay={() => (isCurrent ? togglePlay() : play(track, tracks))}
                      />
                      {!track.owned && (
                        <div className="flex justify-end">
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => moveToCart('TRACK', track.id)}
                          >
                            <ShoppingBag className="h-3.5 w-3.5" aria-hidden="true" />
                            Move to cart
                          </Button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
