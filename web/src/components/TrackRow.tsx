import clsx from 'clsx';
import { Pause, Play } from 'lucide-react';
import { Link } from 'react-router-dom';
import { formatDuration } from '../lib/format';
import type { TrackDTO } from '../lib/types';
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
  return (
    <div
      onDoubleClick={() => onPlay?.()}
      className={clsx(
        'group flex items-center gap-3 rounded-card border px-3 py-2.5 transition-colors',
        isCurrent
          ? 'border-accent/60 bg-accent/10'
          : 'border-border bg-surface hover:border-accent/40',
      )}
    >
      <div className="flex w-7 shrink-0 items-center justify-center text-xs font-medium text-muted">
        {isCurrent && isPlaying ? (
          <span className="inline-flex items-end gap-0.5 h-3.5" aria-label="Playing">
            <span className="w-0.5 h-2 animate-pulse bg-accent" />
            <span className="w-0.5 h-3.5 animate-pulse bg-accent" />
            <span className="w-0.5 h-2.5 animate-pulse bg-accent" />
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
        <p className="truncate text-xs text-muted">{track.artist.name}</p>
      </div>

      <span className="hidden w-12 shrink-0 text-right text-xs text-muted sm:inline">
        {formatDuration(track.durationSec)}
      </span>

      <PriceTag paise={track.pricePaise} className="shrink-0 text-xs font-semibold text-text sm:text-sm" />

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
