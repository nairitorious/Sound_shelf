import { Prisma } from '@prisma/client';
import { Router } from 'express';
import { z } from 'zod';
import { config } from '../config';
import { toAlbumDetailDTO, toAlbumSummaryDTO, toArtistDTO, toTrackDTO } from '../dto';
import { AppError, asyncHandler } from '../errors';
import { requireAdmin, requireAuth } from '../middleware/auth';
import { validate } from '../middleware/validate';
import { prisma } from '../prisma';
import { probeAndCutPreview } from '../services/preview';
import { deleteObject, getObjectBuffer, headObjectInfo, presignPut, putObject } from '../storage';

export const adminRouter = Router();
adminRouter.use(requireAuth, requireAdmin);

const MAX_MASTER_BYTES = 50 * 1024 * 1024;
const COVER_MIME_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/svg+xml': 'svg',
};

const idParamsSchema = z.object({ id: z.string().uuid('Invalid id format') });
const artistBodySchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(100),
  bio: z.string().trim().max(1000).default(''),
});
const artistUpdateSchema = artistBodySchema.partial();

const albumQuerySchema = z.object({
  q: z.string().trim().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

const albumCreateSchema = z.object({
  artistId: z.string().uuid('Invalid artistId'),
  title: z.string().trim().min(1, 'Title is required').max(120),
  genre: z.string().trim().min(1, 'Genre is required').max(40),
  releaseDate: z.coerce.date(),
  pricePaise: z.number().int().min(100).max(1_000_000),
  coverKey: z.string().trim().min(1, 'coverKey is required'),
  featured: z.boolean().optional().default(false),
});
const albumUpdateSchema = albumCreateSchema.partial();

const trackCreateSchema = z.object({
  albumId: z.string().uuid('Invalid albumId'),
  title: z.string().trim().min(1, 'Title is required').max(120),
  trackNo: z.number().int().min(1),
  pricePaise: z.number().int().min(100).max(1_000_000),
  genre: z.string().trim().min(1).max(40).optional(),
  masterKey: z.string().trim().min(1, 'masterKey is required'),
});

const trackUpdateSchema = z.object({
  title: z.string().trim().min(1).max(120).optional(),
  trackNo: z.number().int().min(1).optional(),
  pricePaise: z.number().int().min(100).max(1_000_000).optional(),
  genre: z.string().trim().min(1).max(40).optional(),
  masterKey: z.string().trim().min(1).optional(),
});

const signUploadSchema = z.object({
  kind: z.enum(['cover', 'master']),
  contentType: z.string().trim().min(1),
  entityId: z.string().uuid('Invalid entityId'),
});

adminRouter.get('/admin/artists', asyncHandler(async (_req, res) => {
  const rows = await prisma.artist.findMany({ orderBy: { name: 'asc' } });
  res.json({ items: rows.map(toArtistDTO) });
}));

adminRouter.post('/admin/artists', validate({ body: artistBodySchema }), asyncHandler(async (req, res) => {
  const { name, bio } = req.body as z.infer<typeof artistBodySchema>;
  try {
    const artist = await prisma.artist.create({ data: { name, bio } });
    res.status(201).json({ artist: toArtistDTO(artist) });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      throw new AppError(409, 'CONFLICT', 'An artist with this name already exists');
    }
    throw err;
  }
}));

adminRouter.put('/admin/artists/:id', validate({ params: idParamsSchema, body: artistUpdateSchema }), asyncHandler(async (req, res) => {
  const { id } = req.params as z.infer<typeof idParamsSchema>;
  const data = req.body as z.infer<typeof artistUpdateSchema>;
  try {
    const artist = await prisma.artist.update({ where: { id }, data });
    res.json({ artist: toArtistDTO(artist) });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError) {
      if (err.code === 'P2025') throw new AppError(404, 'NOT_FOUND', 'Artist not found');
      if (err.code === 'P2002') throw new AppError(409, 'CONFLICT', 'Artist name already exists');
    }
    throw err;
  }
}));

adminRouter.delete('/admin/artists/:id', validate({ params: idParamsSchema }), asyncHandler(async (req, res) => {
  const { id } = req.params as z.infer<typeof idParamsSchema>;
  const existing = await prisma.artist.findUnique({ where: { id }, select: { id: true } });
  if (!existing) throw new AppError(404, 'NOT_FOUND', 'Artist not found');
  const albumCount = await prisma.album.count({ where: { artistId: id } });
  if (albumCount > 0) {
    throw new AppError(409, 'CONFLICT', 'Cannot delete an artist who has albums');
  }
  await prisma.artist.delete({ where: { id } });
  res.status(204).send();
}));

adminRouter.get('/admin/albums', validate({ query: albumQuerySchema }), asyncHandler(async (req, res) => {
  const { q, page, limit } = req.query as unknown as z.infer<typeof albumQuerySchema>;
  const where: Prisma.AlbumWhereInput = q ? { title: { contains: q, mode: 'insensitive' } } : {};
  const [rows, total] = await Promise.all([
    prisma.album.findMany({
      where,
      orderBy: [{ createdAt: 'desc' }, { title: 'asc' }],
      skip: (page - 1) * limit,
      take: limit,
      include: { artist: { select: { id: true, name: true } }, _count: { select: { tracks: true } } },
    }),
    prisma.album.count({ where }),
  ]);
  res.json({ items: rows.map((a) => toAlbumSummaryDTO(a)), page, limit, total });
}));

adminRouter.post('/admin/albums', validate({ body: albumCreateSchema }), asyncHandler(async (req, res) => {
  const body = req.body as z.infer<typeof albumCreateSchema>;
  const artist = await prisma.artist.findUnique({ where: { id: body.artistId }, select: { id: true } });
  if (!artist) throw new AppError(404, 'NOT_FOUND', 'Artist not found');
  const album = await prisma.album.create({
    data: body,
    include: { artist: { select: { id: true, name: true } }, tracks: { include: { artist: { select: { id: true, name: true } } } } },
  });
  res.status(201).json(toAlbumDetailDTO(album));
}));

adminRouter.put('/admin/albums/:id', validate({ params: idParamsSchema, body: albumUpdateSchema }), asyncHandler(async (req, res) => {
  const { id } = req.params as z.infer<typeof idParamsSchema>;
  const body = req.body as z.infer<typeof albumUpdateSchema>;
  if (body.artistId) {
    const artist = await prisma.artist.findUnique({ where: { id: body.artistId }, select: { id: true } });
    if (!artist) throw new AppError(404, 'NOT_FOUND', 'Artist not found');
  }
  try {
    const album = await prisma.album.update({
      where: { id },
      data: body,
      include: {
        artist: { select: { id: true, name: true } },
        tracks: { orderBy: { trackNo: 'asc' }, include: { artist: { select: { id: true, name: true } } } },
      },
    });
    res.json(toAlbumDetailDTO(album));
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2025') {
      throw new AppError(404, 'NOT_FOUND', 'Album not found');
    }
    throw err;
  }
}));

adminRouter.delete('/admin/albums/:id', validate({ params: idParamsSchema }), asyncHandler(async (req, res) => {
  const { id } = req.params as z.infer<typeof idParamsSchema>;
  const album = await prisma.album.findUnique({
    where: { id },
    include: { tracks: { select: { id: true, previewKey: true, masterKey: true } } },
  });
  if (!album) throw new AppError(404, 'NOT_FOUND', 'Album not found');

  const trackIds = album.tracks.map((t) => t.id);
  if (trackIds.length > 0) {
    const purchaseCount = await prisma.libraryItem.count({ where: { trackId: { in: trackIds } } });
    if (purchaseCount > 0) {
      throw new AppError(409, 'HAS_PURCHASES', 'Cannot delete an album with purchased tracks');
    }
  }

  await prisma.album.delete({ where: { id } });

  await Promise.all([
    deleteObject(config.S3_BUCKET_PUBLIC, album.coverKey).catch(() => {}),
    ...album.tracks.flatMap((t) => [
      t.previewKey ? deleteObject(config.S3_BUCKET_PUBLIC, t.previewKey).catch(() => {}) : Promise.resolve(),
      t.masterKey ? deleteObject(config.S3_BUCKET_PRIVATE, t.masterKey).catch(() => {}) : Promise.resolve(),
    ]),
  ]);

  res.status(204).send();
}));

adminRouter.post('/admin/tracks', validate({ body: trackCreateSchema }), asyncHandler(async (req, res) => {
  const body = req.body as z.infer<typeof trackCreateSchema>;
  const album = await prisma.album.findUnique({ where: { id: body.albumId } });
  if (!album) throw new AppError(404, 'NOT_FOUND', 'Album not found');
  try {
    const track = await prisma.track.create({
      data: {
        albumId: album.id,
        artistId: album.artistId,
        title: body.title,
        trackNo: body.trackNo,
        durationSec: 0,
        genre: body.genre ?? album.genre,
        pricePaise: body.pricePaise,
        masterKey: body.masterKey,
      },
      include: { album: { select: { id: true, title: true, coverKey: true } }, artist: { select: { id: true, name: true } } },
    });
    res.status(201).json(toTrackDTO(track));
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      throw new AppError(409, 'CONFLICT', 'Track number already exists in this album');
    }
    throw err;
  }
}));

adminRouter.put('/admin/tracks/:id', validate({ params: idParamsSchema, body: trackUpdateSchema }), asyncHandler(async (req, res) => {
  const { id } = req.params as z.infer<typeof idParamsSchema>;
  const data = req.body as z.infer<typeof trackUpdateSchema>;
  try {
    const track = await prisma.track.update({
      where: { id },
      data,
      include: { album: { select: { id: true, title: true, coverKey: true } }, artist: { select: { id: true, name: true } } },
    });
    res.json(toTrackDTO(track));
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError) {
      if (err.code === 'P2025') throw new AppError(404, 'NOT_FOUND', 'Track not found');
      if (err.code === 'P2002') throw new AppError(409, 'CONFLICT', 'Track number already exists in this album');
    }
    throw err;
  }
}));

adminRouter.delete('/admin/tracks/:id', validate({ params: idParamsSchema }), asyncHandler(async (req, res) => {
  const { id } = req.params as z.infer<typeof idParamsSchema>;
  const track = await prisma.track.findUnique({ where: { id } });
  if (!track) throw new AppError(404, 'NOT_FOUND', 'Track not found');
  const purchases = await prisma.libraryItem.count({ where: { trackId: id } });
  if (purchases > 0) {
    throw new AppError(409, 'HAS_PURCHASES', 'Cannot delete a track with existing purchases');
  }
  await prisma.track.delete({ where: { id } });
  await Promise.all([
    track.previewKey ? deleteObject(config.S3_BUCKET_PUBLIC, track.previewKey).catch(() => {}) : Promise.resolve(),
    track.masterKey ? deleteObject(config.S3_BUCKET_PRIVATE, track.masterKey).catch(() => {}) : Promise.resolve(),
  ]);
  res.status(204).send();
}));

adminRouter.post('/admin/tracks/:id/generate-preview', validate({ params: idParamsSchema }), asyncHandler(async (req, res) => {
  const { id } = req.params as z.infer<typeof idParamsSchema>;
  const track = await prisma.track.findUnique({ where: { id } });
  if (!track) throw new AppError(404, 'NOT_FOUND', 'Track not found');
  if (!track.masterKey) throw new AppError(400, 'VALIDATION_ERROR', 'Track has no master audio');

  const head = await headObjectInfo(config.S3_BUCKET_PRIVATE, track.masterKey);
  if (!head) throw new AppError(404, 'NOT_FOUND', 'Master file not found in storage');
  if ((head.contentLength ?? 0) > MAX_MASTER_BYTES) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Master audio exceeds 50 MB limit');
  }

  const masterBuffer = await getObjectBuffer(config.S3_BUCKET_PRIVATE, track.masterKey);
  const { previewBuffer, durationSec } = await probeAndCutPreview(masterBuffer);
  const previewKey = `previews/${track.id}.mp3`;
  await putObject(config.S3_BUCKET_PUBLIC, previewKey, previewBuffer, 'audio/mpeg');

  const updated = await prisma.track.update({
    where: { id: track.id },
    data: { previewKey, durationSec },
    include: { album: { select: { id: true, title: true, coverKey: true } }, artist: { select: { id: true, name: true } } },
  });
  res.json(toTrackDTO(updated));
}));

adminRouter.post('/admin/uploads/sign', validate({ body: signUploadSchema }), asyncHandler(async (req, res) => {
  const { kind, contentType, entityId } = req.body as z.infer<typeof signUploadSchema>;
  let key: string;
  let bucket: string;

  if (kind === 'cover') {
    const ext = COVER_MIME_EXT[contentType];
    if (!ext) {
      throw new AppError(400, 'VALIDATION_ERROR', `Unsupported cover content type: ${contentType}`);
    }
    key = `covers/${entityId}.${ext}`;
    bucket = config.S3_BUCKET_PUBLIC;
  } else {
    if (contentType !== 'audio/mpeg') {
      throw new AppError(400, 'VALIDATION_ERROR', `Unsupported master content type: ${contentType}`);
    }
    key = `masters/${entityId}.mp3`;
    bucket = config.S3_BUCKET_PRIVATE;
  }

  const uploadUrl = await presignPut(bucket, key, contentType, 600);
  res.json({ uploadUrl, key, bucket });
}));

adminRouter.get('/admin/stats', asyncHandler(async (_req, res) => {
  const now = new Date();
  const todayUtc = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const startUtc = new Date(todayUtc.getTime() - 29 * 24 * 60 * 60 * 1000);

  const orders = await prisma.order.findMany({
    where: {
      status: 'PAID',
      paidAt: { gte: startUtc },
    },
    include: { items: true },
  });

  const dailyMap = new Map<string, { revenuePaise: number; orders: number }>();
  for (let i = 0; i < 30; i++) {
    const d = new Date(startUtc.getTime() + i * 24 * 60 * 60 * 1000);
    dailyMap.set(d.toISOString().slice(0, 10), { revenuePaise: 0, orders: 0 });
  }

  let revenuePaise = 0;
  let unitsSold = 0;
  const itemAgg = new Map<
    string,
    {
      itemType: 'TRACK' | 'ALBUM';
      itemId: string;
      title: string;
      artistName: string;
      units: number;
      revenuePaise: number;
    }
  >();

  for (const order of orders) {
    revenuePaise += order.totalPaise;
    const dayKey = (order.paidAt ?? order.createdAt).toISOString().slice(0, 10);
    const bucket = dailyMap.get(dayKey);
    if (bucket) {
      bucket.revenuePaise += order.totalPaise;
      bucket.orders += 1;
    }

    for (const item of order.items) {
      unitsSold += 1;
      const key = `${item.itemType}:${item.itemId}`;
      const existing = itemAgg.get(key) ?? {
        itemType: item.itemType,
        itemId: item.itemId,
        title: item.title,
        artistName: item.artistName,
        units: 0,
        revenuePaise: 0,
      };
      existing.units += 1;
      existing.revenuePaise += item.pricePaise;
      itemAgg.set(key, existing);
    }
  }

  const topItems = Array.from(itemAgg.values())
    .sort((a, b) => {
      if (b.units !== a.units) return b.units - a.units;
      if (b.revenuePaise !== a.revenuePaise) return b.revenuePaise - a.revenuePaise;
      return a.title.localeCompare(b.title);
    })
    .slice(0, 5);

  const daily = Array.from(dailyMap.entries()).map(([date, stats]) => ({
    date,
    revenuePaise: stats.revenuePaise,
    orders: stats.orders,
  }));

  res.json({
    revenuePaise,
    orderCount: orders.length,
    unitsSold,
    topItems,
    daily,
  });
}));
