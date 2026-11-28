import clsx from 'clsx';
import { Link } from 'react-router-dom';

export function GenrePills({
  genres,
  activeGenre,
}: {
  genres: string[];
  activeGenre?: string;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {genres.map((genre) => {
        const active = activeGenre === genre;
        return (
          <Link
            key={genre}
            to={`/search?genre=${encodeURIComponent(genre)}`}
            className={clsx(
              'rounded-full border px-3.5 py-1.5 text-sm font-medium transition-colors',
              active
                ? 'border-accent bg-accent text-accent-fg'
                : 'border-border bg-surface text-text hover:border-accent/60',
            )}
          >
            {genre}
          </Link>
        );
      })}
    </div>
  );
}
