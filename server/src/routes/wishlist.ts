import { Router } from 'express';
import { z } from 'zod';
import { toAlbumSummaryDTO, toTrackDTO } from '../dto';
import { AppError, asyncHandler } from '../errors';
import { requireAuth } from '../middleware/auth';
import { validate } from '../middleware/validate';
import { prisma } from '../prisma';
import { getViewerCatalogState } from '../services/viewerState';

export const wishlistRouter = Router();

const wishlistBodySchema = z.object({
  itemType: z.enum(['TRACK', 'ALBUM']),
  itemId: z.string().uuid('Invalid itemId'),
});

const wishlistParamsSchema = z.object({
  itemType: z.enum(['TRACK', 'ALBUM']),
  itemId: z.string().uuid('Invalid itemId'),
});

wishlistRouter.get(
  '/wishlist',
  requireAuth,
  asyncHandler(async (req, res) => {
    const userId = req.user!.id;
    const rows = await prisma.wishlistItem.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
    });

    const trackIds = rows.filter((r) => r.itemType === 'TRACK').map((r) => r.itemId);
    const albumIds = rows.filter((r) => r.itemType === 'ALBUM').map((r) => r.itemId);

    const [tracks, albums, viewer] = await Promise.all([
      trackIds.length > 0
        ? prisma.track.findMany({
            where: { id: { in: trackIds } },
            include: {
              album: { select: { id: true, title: true, coverKey: true } },
              artist: { select: { id: true, name: true } },
            },
          })
        : Promise.resolve([]),
      albumIds.length > 0
        ? prisma.album.findMany({
            where: { id: { in: albumIds } },
            include: {
              artist: { select: { id: true, name: true } },
              _count: { select: { tracks: true } },
            },
          })
        : Promise.resolve([]),
      getViewerCatalogState(userId, { trackIds, albumIds }),
    ]);

    const trackMap = new Map(tracks.map((t) => [t.id, t]));
    const albumMap = new Map(albums.map((a) => [a.id, a]));

    res.json({
      tracks: trackIds
        .map((id) => trackMap.get(id))
        .filter((t): t is NonNullable<typeof t> => Boolean(t))
        .map((t) =>
          toTrackDTO(t, {
            owned: viewer.ownedTrackIds.has(t.id),
            inWishlist: true,
          }),
        ),
      albums: albumIds
        .map((id) => albumMap.get(id))
        .filter((a): a is NonNullable<typeof a> => Boolean(a))
        .map((a) =>
          toAlbumSummaryDTO(a, {
            ownedTrackCount: viewer.ownedCountByAlbum.get(a.id) ?? 0,
            inWishlist: true,
          }),
        ),
    });
  }),
);

wishlistRouter.post(
  '/wishlist',
  requireAuth,
  validate({ body: wishlistBodySchema }),
  asyncHandler(async (req, res) => {
    const userId = req.user!.id;
    const { itemType, itemId } = req.body as z.infer<typeof wishlistBodySchema>;

    const exists =
      itemType === 'TRACK'
        ? await prisma.track.findUnique({ where: { id: itemId }, select: { id: true } })
        : await prisma.album.findUnique({ where: { id: itemId }, select: { id: true } });

    if (!exists) {
      throw new AppError(404, 'NOT_FOUND', `${itemType.toLowerCase()} not found`);
    }

    await prisma.wishlistItem.createMany({
      data: [{ userId, itemType, itemId }],
      skipDuplicates: true,
    });

    res.status(204).send();
  }),
);

wishlistRouter.delete(
  '/wishlist/:itemType/:itemId',
  requireAuth,
  validate({ params: wishlistParamsSchema }),
  asyncHandler(async (req, res) => {
    const userId = req.user!.id;
    const { itemType, itemId } = req.params as z.infer<typeof wishlistParamsSchema>;

    await prisma.wishlistItem.deleteMany({
      where: { userId, itemType, itemId },
    });

    res.status(204).send();
  }),
);
