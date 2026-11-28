import clsx from 'clsx';
import { Check, Heart, Pause, Play, ShoppingBag } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useCart } from '../hooks/useCart';
import { useWishlist } from '../hooks/useWishlist';
import { formatDuration } from '../lib/format';
import type { TrackDTO } from '../lib/types';
import { useCartStore } from '../store/cart';
import { PriceTag } from './ui/PriceTag';

interface TrackRowProps {
  track: TrackDTO;
  showCover?: boolean;
  isCurrent?: boolean;
  isPlaying?: boolean;
  onPlay?: () => void;
}

export function TrackRow({
  track,
  showCover = false,
  isCurrent = false,
  isPlaying = false,
  onPlay,
}: TrackRowProps) {
  const { addItem, isInCart, isAdding } = useCart();
  const { toggle: toggleWishlist } = useWishlist();
  const openDrawer = useCartStore((s) => s.openDrawer);
  const inCart = isInCart('TRACK', track.id);

  return (
    <div
      onDoubleClick={() => onPlay?.()}
      className={clsx(
        'group flex items-center gap-2 rounded-card border px-3 py-2.5 transition-colors sm:gap-3',
        isCurrent
          ? 'border-accent/60 bg-accent/10'
          : 'border-border bg-surface hover:border-accent/40',
      )}
    >
      <div className="flex w-6 shrink-0 items-center justify-center text-xs font-medium text-muted sm:w-7">
        {isCurrent && isPlaying ? (
          <span className="inline-flex h-3.5 items-end gap-0.5" aria-label="Playing">
            <span className="h-2 w-0.5 animate-pulse bg-accent" />
            <span className="h-3.5 w-0.5 animate-pulse bg-accent" />
            <span className="h-2.5 w-0.5 animate-pulse bg-accent" />
          </span>
        ) : (
          <span>{track.trackNo}</span>
        )}
      </div>

      {showCover && (
        <Link
          to={`/album/${track.album.id}`}
          className="h-10 w-10 shrink-0 overflow-hidden rounded bg-bg"
        >
          <img
            src={track.album.coverUrl}
            alt={`Cover of ${track.album.title} by ${track.artist.name}`}
            className="h-full w-full object-cover"
          />
        </Link>
      )}

      <div className="min-w-0 flex-1">
        <Link
          to={`/track/${track.id}`}
          className={clsx(
            'block truncate text-sm font-medium hover:underline',
            isCurrent ? 'text-accent' : 'text-text',
          )}
        >
          {track.title}
        </Link>
        <Link
          to={`/artist/${track.artist.id}`}
          className="block truncate text-xs text-muted hover:text-text hover:underline"
        >
          {track.artist.name}
        </Link>
      </div>

      <span className="hidden w-12 shrink-0 text-right text-xs text-muted sm:inline">
        {formatDuration(track.durationSec)}
      </span>

      <PriceTag paise={track.pricePaise} className="shrink-0 text-xs font-semibold text-text sm:text-sm" />

      <button
        type="button"
        onClick={() => toggleWishlist('TRACK', track.id, track.inWishlist)}
        aria-label={
          track.inWishlist
            ? `Remove ${track.title} from wishlist`
            : `Add ${track.title} to wishlist`
        }
        aria-pressed={track.inWishlist}
        className={clsx(
          'rounded-btn p-1.5 transition-colors',
          track.inWishlist ? 'text-danger' : 'text-muted hover:text-text',
        )}
      >
        <Heart
          className={clsx('h-4 w-4', track.inWishlist && 'fill-current')}
          aria-hidden="true"
        />
      </button>

      {track.owned ? (
        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-success/15 px-2 py-1 text-xs font-medium text-success">
          <Check className="h-3 w-3" aria-hidden="true" />
          Owned
        </span>
      ) : inCart ? (
        <button
          type="button"
          onClick={openDrawer}
          aria-label={`${track.title} is in cart — open cart`}
          className="inline-flex shrink-0 items-center gap-1 rounded-btn border border-accent/60 bg-accent/10 px-2 py-1 text-xs font-medium text-accent hover:bg-accent/20"
        >
          <Check className="h-3 w-3" aria-hidden="true" />
          <span className="hidden sm:inline">In cart</span>
        </button>
      ) : (
        <button
          type="button"
          onClick={() => addItem('TRACK', track.id)}
          disabled={isAdding}
          aria-label={`Add ${track.title} to cart`}
          className="inline-flex shrink-0 items-center gap-1 rounded-btn border border-border bg-bg px-2 py-1 text-xs font-medium text-text hover:border-accent/60 disabled:opacity-50"
        >
          <ShoppingBag className="h-3 w-3" aria-hidden="true" />
          <span className="hidden sm:inline">Add</span>
        </button>
      )}

      <button
        type="button"
        onClick={() => onPlay?.()}
        disabled={!track.previewUrl}
        aria-label={
          isCurrent && isPlaying
            ? `Pause preview of ${track.title}`
            : `Play preview of ${track.title}`
        }
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-accent text-accent-fg transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
      >
        {isCurrent && isPlaying ? (
          <Pause className="h-4 w-4" aria-hidden="true" />
        ) : (
          <Play className="h-4 w-4 translate-x-0.5" aria-hidden="true" />
        )}
      </button>
    </div>
  );
}
