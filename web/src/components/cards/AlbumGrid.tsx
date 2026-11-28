import type { AlbumSummaryDTO } from '../../lib/types';
import { AlbumCard } from './AlbumCard';

export function AlbumGrid({ albums }: { albums: AlbumSummaryDTO[] }) {
  return (
    <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
      {albums.map((album) => (
        <AlbumCard key={album.id} album={album} />
      ))}
    </div>
  );
}
