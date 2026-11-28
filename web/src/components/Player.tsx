import { Pause, Play, SkipBack, SkipForward, Volume2, VolumeX, X } from 'lucide-react';
import { type KeyboardEvent as ReactKeyboardEvent, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { formatDuration } from '../lib/format';
import { usePlayer } from '../store/player';

export function Player() {
  const queue = usePlayer((s) => s.queue);
  const index = usePlayer((s) => s.index);
  const isPlaying = usePlayer((s) => s.isPlaying);
  const currentTime = usePlayer((s) => s.currentTime);
  const duration = usePlayer((s) => s.duration);
  const volume = usePlayer((s) => s.volume);
  const toggle = usePlayer((s) => s.toggle);
  const next = usePlayer((s) => s.next);
  const prev = usePlayer((s) => s.prev);
  const seek = usePlayer((s) => s.seek);
  const setVolume = usePlayer((s) => s.setVolume);
  const close = usePlayer((s) => s.close);

  const track = index >= 0 && index < queue.length ? queue[index] : null;

  useEffect(() => {
    if (!track) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code !== 'Space') return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (['INPUT', 'TEXTAREA', 'SELECT', 'BUTTON'].includes(target.tagName) ||
          target.isContentEditable)
      ) {
        return;
      }
      e.preventDefault();
      usePlayer.getState().toggle();
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [track]);

  if (!track) return null;

  const totalDuration = duration > 0 ? duration : 30;
  const elapsedText = formatDuration(currentTime);
  const totalText = formatDuration(totalDuration);

  const handleSeekKeyDown = (e: ReactKeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      seek(currentTime - 5);
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      seek(currentTime + 5);
    }
  };

  return (
    <aside
      aria-label="Audio preview player"
      className="fixed inset-x-0 bottom-0 z-50 h-[56px] border-t border-border bg-surface/95 backdrop-blur sm:h-[72px]"
    >
      <div className="mx-auto flex h-full max-w-[1280px] items-center gap-3 px-3 sm:gap-4 sm:px-4 lg:px-6">
        <Link
          to={`/album/${track.album.id}`}
          className="h-10 w-10 shrink-0 overflow-hidden rounded bg-bg sm:h-12 sm:w-12"
        >
          <img
            src={track.album.coverUrl}
            alt={`Cover of ${track.album.title} by ${track.artist.name}`}
            className="h-full w-full object-cover"
          />
        </Link>

        <div className="min-w-0 flex-1 sm:max-w-[220px]">
          <Link
            to={`/track/${track.id}`}
            className="block truncate text-xs font-semibold text-text hover:underline sm:text-sm"
          >
            {track.title}
          </Link>
          <p className="truncate text-[11px] text-muted sm:text-xs">{track.artist.name}</p>
        </div>

        <div className="flex shrink-0 items-center gap-1 sm:gap-2">
          <button
            type="button"
            onClick={prev}
            aria-label="Previous track"
            className="rounded-btn p-1.5 text-muted hover:bg-bg hover:text-text"
          >
            <SkipBack className="h-4 w-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={toggle}
            aria-label={isPlaying ? 'Pause preview' : 'Play preview'}
            className="flex h-8 w-8 items-center justify-center rounded-full bg-accent text-accent-fg hover:opacity-90 sm:h-9 sm:w-9"
          >
            {isPlaying ? (
              <Pause className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Play className="h-4 w-4 translate-x-0.5" aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            onClick={next}
            aria-label="Next track"
            className="rounded-btn p-1.5 text-muted hover:bg-bg hover:text-text"
          >
            <SkipForward className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="hidden min-w-0 flex-1 items-center gap-2 sm:flex">
          <span className="w-10 shrink-0 text-right text-xs tabular-nums text-muted">
            {elapsedText}
          </span>
          <input
            type="range"
            min={0}
            max={totalDuration}
            step={0.1}
            value={Math.min(currentTime, totalDuration)}
            onChange={(e) => seek(Number(e.target.value))}
            onKeyDown={handleSeekKeyDown}
            aria-label="Seek preview"
            aria-valuetext={`${elapsedText} of ${totalText}`}
            className="h-1.5 w-full cursor-pointer accent-accent"
          />
          <span className="w-10 shrink-0 text-xs tabular-nums text-muted">
            {totalText}
          </span>
        </div>

        <span className="hidden shrink-0 rounded-full border border-border px-2.5 py-0.5 text-[11px] font-medium text-muted md:inline-block">
          30s preview
        </span>

        <div className="hidden items-center gap-1.5 sm:flex">
          <button
            type="button"
            onClick={() => setVolume(volume === 0 ? 0.8 : 0)}
            aria-label={volume === 0 ? 'Unmute' : 'Mute'}
            className="rounded p-1 text-muted hover:text-text"
          >
            {volume === 0 ? (
              <VolumeX className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Volume2 className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={volume}
            onChange={(e) => setVolume(Number(e.target.value))}
            aria-label="Volume"
            className="h-1.5 w-20 cursor-pointer accent-accent"
          />
        </div>

        <button
          type="button"
          onClick={close}
          aria-label="Close player"
          className="rounded-btn p-1.5 text-muted hover:bg-bg hover:text-text"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </aside>
  );
}
