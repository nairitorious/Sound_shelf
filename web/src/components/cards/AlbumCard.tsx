import clsx from 'clsx';
import { Heart } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useWishlist } from '../../hooks/useWishlist';
import type { AlbumSummaryDTO } from '../../lib/types';
import { PriceTag } from '../ui/PriceTag';

export function AlbumCard({ album }: { album: AlbumSummaryDTO }) {
  const [imgLoaded, setImgLoaded] = useState(false);
  const { toggle } = useWishlist();

  return (
    <div className="group flex flex-col overflow-hidden rounded-card border border-border bg-surface transition-colors hover:border-accent/60">
      <div className="relative aspect-square w-full overflow-hidden bg-bg">
        <Link to={`/album/${album.id}`} className="block h-full w-full">
          {!imgLoaded && (
            <div className="absolute inset-0 animate-pulse bg-border/40" aria-hidden="true" />
          )}
          <img
            src={album.coverUrl}
            alt={`Cover of ${album.title} by ${album.artist.name}`}
            loading="lazy"
            onLoad={() => setImgLoaded(true)}
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
        </Link>
        <button
          type="button"
          onClick={() => toggle('ALBUM', album.id, album.inWishlist)}
          aria-label={
            album.inWishlist
              ? `Remove ${album.title} from wishlist`
              : `Add ${album.title} to wishlist`
          }
          aria-pressed={album.inWishlist}
          className={clsx(
            'absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-full border border-border bg-bg/85 backdrop-blur transition-colors',
            album.inWishlist ? 'text-danger' : 'text-muted hover:text-text',
          )}
        >
          <Heart
            className={clsx('h-4 w-4', album.inWishlist && 'fill-current')}
            aria-hidden="true"
          />
        </button>
      </div>
      <div className="flex flex-1 flex-col justify-between p-3">
        <div className="min-w-0">
          <Link
            to={`/album/${album.id}`}
            className="block truncate text-sm font-semibold text-text hover:text-accent"
          >
            {album.title}
          </Link>
          <Link
            to={`/artist/${album.artist.id}`}
            className="mt-0.5 block truncate text-xs text-muted hover:text-text hover:underline"
          >
            {album.artist.name}
          </Link>
        </div>
        <div className="mt-2 flex items-center justify-between gap-2 text-xs">
          <span className="truncate rounded-full border border-border px-2 py-0.5 text-muted">
            {album.genre}
          </span>
          <PriceTag paise={album.pricePaise} className="font-semibold text-text" />
        </div>
      </div>
    </div>
  );
}
