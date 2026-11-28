import { Prisma } from '@prisma/client';
import type { CartDTO, CartItemDTO } from '../dto';
import { prisma } from '../prisma';
import { publicUrl } from '../storage';

export interface CartItemRefInput {
  id?: string;
  itemType: 'TRACK' | 'ALBUM';
  itemId: string;
}

export async function getOrCreateCart(userId: string) {
  const existing = await prisma.cart.findUnique({ where: { userId } });
  if (existing) return existing;
  try {
    return await prisma.cart.create({ data: { userId } });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      return prisma.cart.findUniqueOrThrow({ where: { userId } });
    }
    throw err;
  }
}

export async function resolveCartItems(
  refs: CartItemRefInput[],
  userId?: string,
): Promise<{ cart: CartDTO; staleIds: string[] }> {
  if (refs.length === 0) {
    return { cart: { items: [], totalPaise: 0, itemCount: 0 }, staleIds: [] };
  }

  const deduped: CartItemRefInput[] = [];
  const seen = new Set<string>();
  for (const ref of refs) {
    const key = `${ref.itemType}:${ref.itemId}`;
    if (seen.has(key)) continue;
    seen.add(key);
    deduped.push(ref);
  }

  const trackIds = deduped.filter((r) => r.itemType === 'TRACK').map((r) => r.itemId);
  const albumIds = deduped.filter((r) => r.itemType === 'ALBUM').map((r) => r.itemId);

  const [tracks, albums] = await Promise.all([
    trackIds.length > 0
      ? prisma.track.findMany({
          where: { id: { in: trackIds } },
          include: {
            album: { select: { title: true, coverKey: true } },
            artist: { select: { name: true } },
          },
        })
      : Promise.resolve([]),
    albumIds.length > 0
      ? prisma.album.findMany({
          where: { id: { in: albumIds } },
          include: {
            artist: { select: { name: true } },
            tracks: { select: { id: true } },
          },
        })
      : Promise.resolve([]),
  ]);

  const trackMap = new Map(tracks.map((t) => [t.id, t]));
  const albumMap = new Map(albums.map((a) => [a.id, a]));

  const ownedTrackIds = new Set<string>();
  if (userId) {
    const allTrackIds = Array.from(
      new Set([
        ...tracks.map((t) => t.id),
        ...albums.flatMap((a) => a.tracks.map((t) => t.id)),
      ]),
    );
    if (allTrackIds.length > 0) {
      const owned = await prisma.libraryItem.findMany({
        where: { userId, trackId: { in: allTrackIds } },
        select: { trackId: true },
      });
      for (const row of owned) ownedTrackIds.add(row.trackId);
    }
  }

  const items: CartItemDTO[] = [];
  const staleIds: string[] = [];

  for (const ref of deduped) {
    if (ref.itemType === 'TRACK') {
      const track = trackMap.get(ref.itemId);
      if (!track || (userId && ownedTrackIds.has(track.id))) {
        if (ref.id) staleIds.push(ref.id);
        continue;
      }
      items.push({
        id: ref.id ?? `TRACK:${track.id}`,
        itemType: 'TRACK',
        itemId: track.id,
        title: track.title,
        artistName: track.artist.name,
        coverUrl: publicUrl(track.album.coverKey),
        pricePaise: track.pricePaise,
      });
    } else {
      const album = albumMap.get(ref.itemId);
      const allTracksOwned =
        album &&
        album.tracks.length > 0 &&
        album.tracks.every((t) => ownedTrackIds.has(t.id));
      if (!album || (userId && allTracksOwned)) {
        if (ref.id) staleIds.push(ref.id);
        continue;
      }
      items.push({
        id: ref.id ?? `ALBUM:${album.id}`,
        itemType: 'ALBUM',
        itemId: album.id,
        title: album.title,
        artistName: album.artist.name,
        coverUrl: publicUrl(album.coverKey),
        pricePaise: album.pricePaise,
      });
    }
  }

  const totalPaise = items.reduce((sum, item) => sum + item.pricePaise, 0);
  return {
    cart: {
      items,
      totalPaise,
      itemCount: items.length,
    },
    staleIds,
  };
}

export async function getUserCartDTO(userId: string): Promise<CartDTO> {
  const cart = await getOrCreateCart(userId);
  const rows = await prisma.cartItem.findMany({
    where: { cartId: cart.id },
    orderBy: { createdAt: 'asc' },
  });

  const { cart: dto, staleIds } = await resolveCartItems(
    rows.map((r) => ({ id: r.id, itemType: r.itemType, itemId: r.itemId })),
    userId,
  );

  if (staleIds.length > 0) {
    await prisma.cartItem.deleteMany({
      where: { id: { in: staleIds }, cartId: cart.id },
    });
  }

  return dto;
}

export async function isItemOwnedByUser(
  userId: string,
  itemType: 'TRACK' | 'ALBUM',
  itemId: string,
): Promise<{ exists: boolean; owned: boolean }> {
  if (itemType === 'TRACK') {
    const track = await prisma.track.findUnique({ where: { id: itemId }, select: { id: true } });
    if (!track) return { exists: false, owned: false };
    const owned = await prisma.libraryItem.findUnique({
      where: { userId_trackId: { userId, trackId: itemId } },
      select: { id: true },
    });
    return { exists: true, owned: Boolean(owned) };
  }

  const album = await prisma.album.findUnique({
    where: { id: itemId },
    select: { id: true, tracks: { select: { id: true } } },
  });
  if (!album) return { exists: false, owned: false };
  if (album.tracks.length === 0) return { exists: true, owned: false };

  const ownedCount = await prisma.libraryItem.count({
    where: {
      userId,
      trackId: { in: album.tracks.map((t) => t.id) },
    },
  });
  return { exists: true, owned: ownedCount === album.tracks.length };
}

export async function addItemToUserCart(
  cartId: string,
  itemType: 'TRACK' | 'ALBUM',
  itemId: string,
): Promise<void> {
  await prisma.cartItem.createMany({
    data: [{ cartId, itemType, itemId }],
    skipDuplicates: true,
  });
}
