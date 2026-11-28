import { Router } from 'express';
import { z } from 'zod';
import { config } from '../config';
import { toTrackDTO } from '../dto';
import { AppError, asyncHandler } from '../errors';
import { requireAuth } from '../middleware/auth';
import { validate } from '../middleware/validate';
import { prisma } from '../prisma';
import { getViewerCatalogState } from '../services/viewerState';
import { presignGet } from '../storage';

export const libraryRouter = Router();

const downloadParamsSchema = z.object({
  trackId: z.string().uuid('Invalid track id'),
});

function sanitizeFilenamePart(value: string): string {
  return value
    .replace(/[/\\?%*:|"<>]/g, '_')
    .replace(/[\x00-\x1f\x7f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

libraryRouter.get(
  '/library',
  requireAuth,
  asyncHandler(async (req, res) => {
    const userId = req.user!.id;
    const rows = await prisma.libraryItem.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      include: {
        track: {
          include: {
            album: { select: { id: true, title: true, coverKey: true } },
            artist: { select: { id: true, name: true } },
          },
        },
      },
    });

    const viewer = await getViewerCatalogState(userId, {
      trackIds: rows.map((r) => r.trackId),
    });

    res.json({
      items: rows.map((row) => ({
        track: toTrackDTO(row.track, {
          owned: true,
          inWishlist: viewer.wishlistedTrackIds.has(row.trackId),
        }),
        purchasedAt: row.createdAt.toISOString(),
        downloadsUsed: row.downloadCount,
        downloadsRemaining: Math.max(0, config.DOWNLOAD_LIMIT - row.downloadCount),
      })),
    });
  }),
);

libraryRouter.post(
  '/library/:trackId/download',
  requireAuth,
  validate({ params: downloadParamsSchema }),
  asyncHandler(async (req, res) => {
    const userId = req.user!.id;
    const { trackId } = req.params as z.infer<typeof downloadParamsSchema>;

    const item = await prisma.libraryItem.findUnique({
      where: { userId_trackId: { userId, trackId } },
      include: {
        track: {
          include: {
            artist: { select: { name: true } },
          },
        },
      },
    });

    if (!item) {
      throw new AppError(403, 'NOT_OWNED', 'You do not own this track');
    }

    if (!item.track.masterKey) {
      throw new AppError(404, 'NOT_FOUND', 'Master audio file is not available');
    }

    if (item.downloadCount >= config.DOWNLOAD_LIMIT) {
      throw new AppError(403, 'DOWNLOAD_LIMIT_REACHED', 'Download limit reached for this track');
    }

    const updated = await prisma.libraryItem.updateMany({
      where: {
        id: item.id,
        downloadCount: { lt: config.DOWNLOAD_LIMIT },
      },
      data: {
        downloadCount: { increment: 1 },
      },
    });

    if (updated.count === 0) {
      throw new AppError(403, 'DOWNLOAD_LIMIT_REACHED', 'Download limit reached for this track');
    }

    const refreshed = await prisma.libraryItem.findUniqueOrThrow({
      where: { id: item.id },
      select: { downloadCount: true },
    });

    const artistPart = sanitizeFilenamePart(item.track.artist.name) || 'Artist';
    const titlePart = sanitizeFilenamePart(item.track.title) || 'Track';
    const filename = `${artistPart} - ${titlePart}.mp3`;

    const url = await presignGet(
      config.S3_BUCKET_PRIVATE,
      item.track.masterKey,
      config.DOWNLOAD_URL_TTL_SECONDS,
      {
        responseContentDisposition: `attachment; filename="${filename}"`,
      },
    );

    res.json({
      url,
      expiresInSeconds: config.DOWNLOAD_URL_TTL_SECONDS,
      downloadsRemaining: Math.max(0, config.DOWNLOAD_LIMIT - refreshed.downloadCount),
    });
  }),
);
