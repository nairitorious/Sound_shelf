import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { AlbumSummaryDTO } from '../../lib/types';
import { PriceTag } from '../ui/PriceTag';

export function AlbumCard({ album }: { album: AlbumSummaryDTO }) {
  const [imgLoaded, setImgLoaded] = useState(false);

  return (
    <Link
      to={`/album/${album.id}`}
      className="group flex flex-col overflow-hidden rounded-card border border-border bg-surface transition-colors hover:border-accent/60"
    >
      <div className="relative aspect-square w-full overflow-hidden bg-bg">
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
      </div>
      <div className="flex flex-1 flex-col justify-between p-3">
        <div className="min-w-0">
          <h3 className="truncate text-sm font-semibold text-text group-hover:text-accent">
            {album.title}
          </h3>
          <p className="mt-0.5 truncate text-xs text-muted">{album.artist.name}</p>
        </div>
        <div className="mt-2 flex items-center justify-between gap-2 text-xs">
          <span className="truncate rounded-full border border-border px-2 py-0.5 text-muted">
            {album.genre}
          </span>
          <PriceTag paise={album.pricePaise} className="font-semibold text-text" />
        </div>
      </div>
    </Link>
  );
}
