import { prisma } from '../prisma';

export interface ViewerCatalogState {
  ownedTrackIds: Set<string>;
  ownedCountByAlbum: Map<string, number>;
  wishlistedTrackIds: Set<string>;
  wishlistedAlbumIds: Set<string>;
}

const EMPTY_STATE: ViewerCatalogState = {
  ownedTrackIds: new Set(),
  ownedCountByAlbum: new Map(),
  wishlistedTrackIds: new Set(),
  wishlistedAlbumIds: new Set(),
};

export async function getViewerCatalogState(
  userId: string | undefined,
  opts: { trackIds?: string[]; albumIds?: string[] },
): Promise<ViewerCatalogState> {
  if (!userId) return EMPTY_STATE;

  const trackIds = Array.from(new Set(opts.trackIds ?? []));
  const albumIds = Array.from(new Set(opts.albumIds ?? []));

  if (trackIds.length === 0 && albumIds.length === 0) {
    return EMPTY_STATE;
  }

  const libraryOr = [
    ...(trackIds.length > 0 ? [{ trackId: { in: trackIds } }] : []),
    ...(albumIds.length > 0 ? [{ track: { albumId: { in: albumIds } } }] : []),
  ];

  const wishlistOr = [
    ...(trackIds.length > 0 ? [{ itemType: 'TRACK' as const, itemId: { in: trackIds } }] : []),
    ...(albumIds.length > 0 ? [{ itemType: 'ALBUM' as const, itemId: { in: albumIds } }] : []),
  ];

  const [libraryRows, wishlistRows] = await Promise.all([
    prisma.libraryItem.findMany({
      where: {
        userId,
        OR: libraryOr,
      },
      select: {
        trackId: true,
        track: { select: { albumId: true } },
      },
    }),
    prisma.wishlistItem.findMany({
      where: {
        userId,
        OR: wishlistOr,
      },
      select: {
        itemType: true,
        itemId: true,
      },
    }),
  ]);

  const ownedTrackIds = new Set<string>();
  const ownedCountByAlbum = new Map<string, number>();
  for (const row of libraryRows) {
    ownedTrackIds.add(row.trackId);
    const aid = row.track.albumId;
    ownedCountByAlbum.set(aid, (ownedCountByAlbum.get(aid) ?? 0) + 1);
  }

  const wishlistedTrackIds = new Set<string>();
  const wishlistedAlbumIds = new Set<string>();
  for (const row of wishlistRows) {
    if (row.itemType === 'TRACK') {
      wishlistedTrackIds.add(row.itemId);
    } else {
      wishlistedAlbumIds.add(row.itemId);
    }
  }

  return {
    ownedTrackIds,
    ownedCountByAlbum,
    wishlistedTrackIds,
    wishlistedAlbumIds,
  };
}
