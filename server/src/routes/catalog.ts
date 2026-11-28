import type { Prisma } from '@prisma/client';
import { Router } from 'express';
import { z } from 'zod';
import {
  toAlbumDetailDTO,
  toAlbumSummaryDTO,
  toArtistDTO,
  toTrackDTO,
} from '../dto';
import { AppError, asyncHandler } from '../errors';
import { optionalAuth } from '../middleware/auth';
import { validate } from '../middleware/validate';
import { prisma } from '../prisma';
import { getViewerCatalogState } from '../services/viewerState';

export const catalogRouter = Router();

const idParamsSchema = z.object({
  id: z.string().uuid('Invalid id format'),
});

const sortSchema = z.enum(['newest', 'price_asc', 'price_desc', 'title']).default('newest');

const albumsQuerySchema = z.object({
  genre: z.string().trim().min(1).optional(),
  artistId: z.string().uuid().optional(),
  featured: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
  sort: sortSchema,
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

const tracksQuerySchema = z
  .object({
    genre: z.string().trim().min(1).optional(),
    albumId: z.string().uuid().optional(),
    artistId: z.string().uuid().optional(),
    minPrice: z.coerce.number().int().min(0).optional(),
    maxPrice: z.coerce.number().int().min(0).optional(),
    sort: sortSchema,
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(20),
  })
  .refine(
    (q) => q.minPrice === undefined || q.maxPrice === undefined || q.minPrice <= q.maxPrice,
    { message: 'minPrice must be less than or equal to maxPrice', path: ['minPrice'] },
  );

function albumOrderBy(
  sort: z.infer<typeof sortSchema>,
): Prisma.AlbumOrderByWithRelationInput[] {
  switch (sort) {
    case 'price_asc':
      return [{ pricePaise: 'asc' }, { title: 'asc' }];
    case 'price_desc':
      return [{ pricePaise: 'desc' }, { title: 'asc' }];
    case 'title':
      return [{ title: 'asc' }];
    case 'newest':
    default:
      return [{ releaseDate: 'desc' }, { title: 'asc' }];
  }
}

function trackOrderBy(
  sort: z.infer<typeof sortSchema>,
): Prisma.TrackOrderByWithRelationInput[] {
  switch (sort) {
    case 'price_asc':
      return [{ pricePaise: 'asc' }, { title: 'asc' }];
    case 'price_desc':
      return [{ pricePaise: 'desc' }, { title: 'asc' }];
    case 'title':
      return [{ title: 'asc' }];
    case 'newest':
    default:
      return [{ album: { releaseDate: 'desc' } }, { trackNo: 'asc' }];
  }
}

catalogRouter.get(
  '/genres',
  asyncHandler(async (_req, res) => {
    const rows = await prisma.album.findMany({
      distinct: ['genre'],
      select: { genre: true },
      orderBy: { genre: 'asc' },
    });
    res.json({ items: rows.map((r) => r.genre) });
  }),
);

catalogRouter.get(
  '/albums',
  optionalAuth,
  validate({ query: albumsQuerySchema }),
  asyncHandler(async (req, res) => {
    const { genre, artistId, featured, sort, page, limit } =
      req.query as unknown as z.infer<typeof albumsQuerySchema>;

    const where: Prisma.AlbumWhereInput = {
      ...(genre !== undefined ? { genre } : {}),
      ...(artistId !== undefined ? { artistId } : {}),
      ...(featured !== undefined ? { featured } : {}),
    };

    const [rows, total] = await Promise.all([
      prisma.album.findMany({
        where,
        orderBy: albumOrderBy(sort),
        skip: (page - 1) * limit,
        take: limit,
        include: {
          artist: { select: { id: true, name: true } },
          _count: { select: { tracks: true } },
        },
      }),
      prisma.album.count({ where }),
    ]);

    const viewer = await getViewerCatalogState(req.user?.id, {
      albumIds: rows.map((a) => a.id),
    });

    res.json({
      items: rows.map((album) =>
        toAlbumSummaryDTO(album, {
          ownedTrackCount: viewer.ownedCountByAlbum.get(album.id) ?? 0,
          inWishlist: viewer.wishlistedAlbumIds.has(album.id),
        }),
      ),
      page,
      limit,
      total,
    });
  }),
);

catalogRouter.get(
  '/albums/:id',
  optionalAuth,
  validate({ params: idParamsSchema }),
  asyncHandler(async (req, res) => {
    const { id } = req.params as z.infer<typeof idParamsSchema>;
    const album = await prisma.album.findUnique({
      where: { id },
      include: {
        artist: { select: { id: true, name: true } },
        tracks: {
          orderBy: { trackNo: 'asc' },
          include: {
            artist: { select: { id: true, name: true } },
          },
        },
      },
    });

    if (!album) {
      throw new AppError(404, 'NOT_FOUND', 'Album not found');
    }

    const viewer = await getViewerCatalogState(req.user?.id, {
      albumIds: [album.id],
      trackIds: album.tracks.map((t) => t.id),
    });

    res.json(
      toAlbumDetailDTO(album, {
        ownedTrackIds: viewer.ownedTrackIds,
        wishlistedTrackIds: viewer.wishlistedTrackIds,
        inWishlist: viewer.wishlistedAlbumIds.has(album.id),
      }),
    );
  }),
);

catalogRouter.get(
  '/tracks',
  optionalAuth,
  validate({ query: tracksQuerySchema }),
  asyncHandler(async (req, res) => {
    const { genre, albumId, artistId, minPrice, maxPrice, sort, page, limit } =
      req.query as unknown as z.infer<typeof tracksQuerySchema>;

    const priceFilter: Prisma.IntFilter | undefined =
      minPrice !== undefined || maxPrice !== undefined
        ? {
            ...(minPrice !== undefined ? { gte: minPrice } : {}),
            ...(maxPrice !== undefined ? { lte: maxPrice } : {}),
          }
        : undefined;

    const where: Prisma.TrackWhereInput = {
      ...(genre !== undefined ? { genre } : {}),
      ...(albumId !== undefined ? { albumId } : {}),
      ...(artistId !== undefined ? { artistId } : {}),
      ...(priceFilter !== undefined ? { pricePaise: priceFilter } : {}),
    };

    const [rows, total] = await Promise.all([
      prisma.track.findMany({
        where,
        orderBy: trackOrderBy(sort),
        skip: (page - 1) * limit,
        take: limit,
        include: {
          album: { select: { id: true, title: true, coverKey: true } },
          artist: { select: { id: true, name: true } },
        },
      }),
      prisma.track.count({ where }),
    ]);

    const viewer = await getViewerCatalogState(req.user?.id, {
      trackIds: rows.map((t) => t.id),
    });

    res.json({
      items: rows.map((track) =>
        toTrackDTO(track, {
          owned: viewer.ownedTrackIds.has(track.id),
          inWishlist: viewer.wishlistedTrackIds.has(track.id),
        }),
      ),
      page,
      limit,
      total,
    });
  }),
);

catalogRouter.get(
  '/tracks/:id',
  optionalAuth,
  validate({ params: idParamsSchema }),
  asyncHandler(async (req, res) => {
    const { id } = req.params as z.infer<typeof idParamsSchema>;
    const track = await prisma.track.findUnique({
      where: { id },
      include: {
        album: { select: { id: true, title: true, coverKey: true } },
        artist: { select: { id: true, name: true } },
      },
    });

    if (!track) {
      throw new AppError(404, 'NOT_FOUND', 'Track not found');
    }

    const viewer = await getViewerCatalogState(req.user?.id, {
      trackIds: [track.id],
    });

    res.json(
      toTrackDTO(track, {
        owned: viewer.ownedTrackIds.has(track.id),
        inWishlist: viewer.wishlistedTrackIds.has(track.id),
      }),
    );
  }),
);

catalogRouter.get(
  '/artists/:id',
  optionalAuth,
  validate({ params: idParamsSchema }),
  asyncHandler(async (req, res) => {
    const { id } = req.params as z.infer<typeof idParamsSchema>;
    const artist = await prisma.artist.findUnique({ where: { id } });

    if (!artist) {
      throw new AppError(404, 'NOT_FOUND', 'Artist not found');
    }

    const [albums, popularTracks] = await Promise.all([
      prisma.album.findMany({
        where: { artistId: id },
        orderBy: { releaseDate: 'desc' },
        include: {
          artist: { select: { id: true, name: true } },
          _count: { select: { tracks: true } },
        },
      }),
      prisma.track.findMany({
        where: { artistId: id },
        orderBy: [{ album: { releaseDate: 'desc' } }, { trackNo: 'asc' }],
        take: 5,
        include: {
          album: { select: { id: true, title: true, coverKey: true } },
          artist: { select: { id: true, name: true } },
        },
      }),
    ]);

    const viewer = await getViewerCatalogState(req.user?.id, {
      albumIds: albums.map((a) => a.id),
      trackIds: popularTracks.map((t) => t.id),
    });

    res.json({
      artist: toArtistDTO(artist),
      albums: albums.map((album) =>
        toAlbumSummaryDTO(album, {
          ownedTrackCount: viewer.ownedCountByAlbum.get(album.id) ?? 0,
          inWishlist: viewer.wishlistedAlbumIds.has(album.id),
        }),
      ),
      popularTracks: popularTracks.map((track) =>
        toTrackDTO(track, {
          owned: viewer.ownedTrackIds.has(track.id),
          inWishlist: viewer.wishlistedTrackIds.has(track.id),
        }),
      ),
    });
  }),
);
