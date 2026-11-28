import type { Prisma } from '@prisma/client';
import { Router } from 'express';
import { z } from 'zod';
import { toAlbumSummaryDTO, toArtistDTO, toTrackDTO } from '../dto';
import { asyncHandler } from '../errors';
import { optionalAuth } from '../middleware/auth';
import { validate } from '../middleware/validate';
import { prisma } from '../prisma';
import { getViewerCatalogState } from '../services/viewerState';

export const searchRouter = Router();

const searchQuerySchema = z
  .object({
    q: z
      .string()
      .trim()
      .min(1, 'Search query must not be empty')
      .max(80, 'Search query must be at most 80 characters'),
    genre: z.string().trim().min(1).optional(),
    minPrice: z.coerce.number().int().min(0).optional(),
    maxPrice: z.coerce.number().int().min(0).optional(),
    limit: z.coerce.number().int().min(1).max(20).default(10),
  })
  .refine(
    (q) => q.minPrice === undefined || q.maxPrice === undefined || q.minPrice <= q.maxPrice,
    { message: 'minPrice must be less than or equal to maxPrice', path: ['minPrice'] },
  );

function rankMatch(text: string, qLower: string): number {
  const lower = text.toLowerCase();
  if (lower === qLower) return 0;
  if (lower.startsWith(qLower)) return 1;
  return 2;
}

function rankAndSlice<T>(items: T[], getTitle: (item: T) => string, qLower: string, limit: number): T[] {
  return [...items]
    .sort((a, b) => {
      const titleA = getTitle(a);
      const titleB = getTitle(b);
      const rankDiff = rankMatch(titleA, qLower) - rankMatch(titleB, qLower);
      if (rankDiff !== 0) return rankDiff;
      return titleA.localeCompare(titleB);
    })
    .slice(0, limit);
}

searchRouter.get(
  '/search',
  optionalAuth,
  validate({ query: searchQuerySchema }),
  asyncHandler(async (req, res) => {
    const { q, genre, minPrice, maxPrice, limit } =
      req.query as unknown as z.infer<typeof searchQuerySchema>;

    const qLower = q.toLowerCase();
    const priceFilter: Prisma.IntFilter | undefined =
      minPrice !== undefined || maxPrice !== undefined
        ? {
            ...(minPrice !== undefined ? { gte: minPrice } : {}),
            ...(maxPrice !== undefined ? { lte: maxPrice } : {}),
          }
        : undefined;

    const [tracks, albums, artists] = await Promise.all([
      prisma.track.findMany({
        where: {
          ...(genre !== undefined ? { genre } : {}),
          ...(priceFilter !== undefined ? { pricePaise: priceFilter } : {}),
          OR: [
            { title: { contains: q, mode: 'insensitive' } },
            { album: { title: { contains: q, mode: 'insensitive' } } },
            { artist: { name: { contains: q, mode: 'insensitive' } } },
          ],
        },
        include: {
          album: { select: { id: true, title: true, coverKey: true } },
          artist: { select: { id: true, name: true } },
        },
      }),
      prisma.album.findMany({
        where: {
          ...(genre !== undefined ? { genre } : {}),
          ...(priceFilter !== undefined ? { pricePaise: priceFilter } : {}),
          OR: [
            { title: { contains: q, mode: 'insensitive' } },
            { artist: { name: { contains: q, mode: 'insensitive' } } },
          ],
        },
        include: {
          artist: { select: { id: true, name: true } },
          _count: { select: { tracks: true } },
        },
      }),
      prisma.artist.findMany({
        where: {
          name: { contains: q, mode: 'insensitive' },
        },
      }),
    ]);

    const rankedTracks = rankAndSlice(tracks, (t) => t.title, qLower, limit);
    const rankedAlbums = rankAndSlice(albums, (a) => a.title, qLower, limit);
    const rankedArtists = rankAndSlice(artists, (a) => a.name, qLower, limit);

    const viewer = await getViewerCatalogState(req.user?.id, {
      trackIds: rankedTracks.map((t) => t.id),
      albumIds: rankedAlbums.map((a) => a.id),
    });

    res.json({
      tracks: rankedTracks.map((track) =>
        toTrackDTO(track, {
          owned: viewer.ownedTrackIds.has(track.id),
          inWishlist: viewer.wishlistedTrackIds.has(track.id),
        }),
      ),
      albums: rankedAlbums.map((album) =>
        toAlbumSummaryDTO(album, {
          ownedTrackCount: viewer.ownedCountByAlbum.get(album.id) ?? 0,
          inWishlist: viewer.wishlistedAlbumIds.has(album.id),
        }),
      ),
      artists: rankedArtists.map(toArtistDTO),
    });
  }),
);
