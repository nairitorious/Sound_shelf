import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { config } from '../src/config';
import { prisma } from '../src/prisma';
import { getFfmpegBinary } from '../src/services/preview';
import { deleteObject, putObject } from '../src/storage';
import { createCatalogFixture, createUser, loginAs, resetDb } from './helpers';

const execFileAsync = promisify(execFile);

async function makeTinyMp3(seconds = 3): Promise<Buffer> {
  const tmpPath = path.join(os.tmpdir(), `ss-test-${randomUUID()}.mp3`);
  try {
    await execFileAsync(getFfmpegBinary(), [
      '-y',
      '-f',
      'lavfi',
      '-i',
      `sine=frequency=440:duration=${seconds}`,
      '-ac',
      '1',
      '-b:a',
      '64k',
      tmpPath,
    ]);
    return await fs.readFile(tmpPath);
  } finally {
    await fs.rm(tmpPath, { force: true });
  }
}

describe('Admin API', () => {
  const app = createApp({ rateLimit: false });
  const cleanupPublic: string[] = [];
  const cleanupPrivate: string[] = [];

  beforeEach(async () => {
    await resetDb();
  });

  afterEach(async () => {
    while (cleanupPublic.length > 0) {
      await deleteObject(config.S3_BUCKET_PUBLIC, cleanupPublic.pop()!).catch(() => {});
    }
    while (cleanupPrivate.length > 0) {
      await deleteObject(config.S3_BUCKET_PRIVATE, cleanupPrivate.pop()!).catch(() => {});
    }
  });

  it('rejects anonymous (401) and non-admin users (403) on admin routes', async () => {
    const { user, password } = await createUser({ email: 'normal@example.com', role: 'USER' });
    const agent = await loginAs(app, user.email, password);

    const routes = [
      { method: 'get', path: '/api/v1/admin/artists' },
      { method: 'post', path: '/api/v1/admin/artists' },
      { method: 'get', path: '/api/v1/admin/albums' },
      { method: 'post', path: '/api/v1/admin/albums' },
      { method: 'post', path: '/api/v1/admin/tracks' },
      { method: 'post', path: '/api/v1/admin/uploads/sign' },
    ] as const;

    for (const r of routes) {
      const anonRes = await (request(app)[r.method])(r.path).send({});
      expect(anonRes.status).toBe(401);

      const userRes = await (agent[r.method])(r.path).send({});
      expect(userRes.status).toBe(403);
    }
  });

  it('creates artists, albums, tracks, enforces duplicate trackNo 409, and blocks purchased album deletion', async () => {
    const { user: admin, password } = await createUser({ email: 'admin@example.com', role: 'ADMIN' });
    const agent = await loginAs(app, admin.email, password);

    const artistRes = await agent
      .post('/api/v1/admin/artists')
      .send({ name: 'Solar Echo', bio: 'Test artist' });
    expect(artistRes.status).toBe(201);
    const artistId = artistRes.body.artist.id as string;

    const albumRes = await agent.post('/api/v1/admin/albums').send({
      artistId,
      title: 'Prism Dawn',
      genre: 'Electronic',
      releaseDate: '2026-01-10',
      pricePaise: 19900,
      coverKey: 'covers/test-cover.svg',
      featured: true,
    });
    expect(albumRes.status).toBe(201);
    const albumId = albumRes.body.id as string;

    const track1 = await agent.post('/api/v1/admin/tracks').send({
      albumId,
      title: 'Opening Pulse',
      trackNo: 1,
      pricePaise: 1900,
      masterKey: 'masters/test-1.mp3',
    });
    expect(track1.status).toBe(201);

    const dupTrack = await agent.post('/api/v1/admin/tracks').send({
      albumId,
      title: 'Duplicate TrackNo',
      trackNo: 1,
      pricePaise: 1900,
      masterKey: 'masters/test-2.mp3',
    });
    expect(dupTrack.status).toBe(409);

    // Purchase track1 -> deleting album should return 409 HAS_PURCHASES
    const { user: buyer } = await createUser({ email: 'buyer@example.com' });
    const order = await prisma.order.create({
      data: { userId: buyer.id, status: 'PAID', totalPaise: 1900, provider: 'mock', paidAt: new Date() },
    });
    await prisma.libraryItem.create({
      data: { userId: buyer.id, trackId: track1.body.id, orderId: order.id },
    });

    const delBlocked = await agent.delete(`/api/v1/admin/albums/${albumId}`);
    expect(delBlocked.status).toBe(409);
    expect(delBlocked.body.error.code).toBe('HAS_PURCHASES');
  });

  it('signs valid uploads, rejects unsupported content types, generates previews, and blocks oversize masters', async () => {
    const { albums } = await createCatalogFixture();
    const { user: admin, password } = await createUser({ email: 'admin2@example.com', role: 'ADMIN' });
    const agent = await loginAs(app, admin.email, password);

    const badSign = await agent.post('/api/v1/admin/uploads/sign').send({
      kind: 'cover',
      contentType: 'application/pdf',
      entityId: albums[0].id,
    });
    expect(badSign.status).toBe(400);

    const trackId = randomUUID();
    const signMaster = await agent.post('/api/v1/admin/uploads/sign').send({
      kind: 'master',
      contentType: 'audio/mpeg',
      entityId: trackId,
    });
    expect(signMaster.status).toBe(200);
    expect(signMaster.body.key).toBe(`masters/${trackId}.mp3`);

    const mp3 = await makeTinyMp3(3);
    const putRes = await fetch(signMaster.body.uploadUrl, {
      method: 'PUT',
      headers: { 'Content-Type': 'audio/mpeg' },
      body: new Uint8Array(mp3),
    });
    expect(putRes.ok).toBe(true);
    cleanupPrivate.push(signMaster.body.key);

    const createdTrack = await agent.post('/api/v1/admin/tracks').send({
      albumId: albums[0].id,
      title: 'Tiny Synth',
      trackNo: 9,
      pricePaise: 1500,
      masterKey: signMaster.body.key,
    });
    expect(createdTrack.status).toBe(201);

    const genRes = await agent.post(`/api/v1/admin/tracks/${createdTrack.body.id}/generate-preview`);
    expect(genRes.status).toBe(200);
    expect(genRes.body.durationSec).toBe(3);
    expect(genRes.body.previewUrl).toContain(`/previews/${createdTrack.body.id}.mp3`);
    cleanupPublic.push(`previews/${createdTrack.body.id}.mp3`);

    const previewFetch = await fetch(genRes.body.previewUrl);
    expect(previewFetch.status).toBe(200);
    expect(previewFetch.headers.get('content-type')).toBe('audio/mpeg');

    // Oversize master (> 50 MB) -> 400
    const oversizeKey = `masters/${randomUUID()}.mp3`;
    const bigBuf = Buffer.alloc(51 * 1024 * 1024);
    await putObject(config.S3_BUCKET_PRIVATE, oversizeKey, bigBuf, 'audio/mpeg');
    cleanupPrivate.push(oversizeKey);

    const bigTrack = await agent.post('/api/v1/admin/tracks').send({
      albumId: albums[0].id,
      title: 'Too Big',
      trackNo: 10,
      pricePaise: 1500,
      masterKey: oversizeKey,
    });
    const bigGen = await agent.post(`/api/v1/admin/tracks/${bigTrack.body.id}/generate-preview`);
    expect(bigGen.status).toBe(400);
    expect(bigGen.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('aggregates 30-day sales stats excluding pending and older orders', async () => {
    const { tracks, albums } = await createCatalogFixture();
    const { user: admin, password } = await createUser({ email: 'stats-admin@example.com', role: 'ADMIN' });
    const { user: buyer } = await createUser({ email: 'stats-buyer@example.com' });
    const agent = await loginAs(app, admin.email, password);

    const now = new Date();
    const todayUtc = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 12, 0, 0));
    const twoDaysAgo = new Date(todayUtc.getTime() - 2 * 24 * 60 * 60 * 1000);
    const fiveDaysAgo = new Date(todayUtc.getTime() - 5 * 24 * 60 * 60 * 1000);
    const fortyDaysAgo = new Date(todayUtc.getTime() - 40 * 24 * 60 * 60 * 1000);

    await prisma.order.create({
      data: {
        userId: buyer.id,
        status: 'PAID',
        totalPaise: 1500,
        provider: 'mock',
        paidAt: todayUtc,
        items: {
          create: [{ itemType: 'TRACK', itemId: tracks[0].id, title: tracks[0].title, artistName: 'Neon Harbor', pricePaise: 1500 }],
        },
      },
    });
    await prisma.order.create({
      data: {
        userId: buyer.id,
        status: 'PAID',
        totalPaise: 21400,
        provider: 'mock',
        paidAt: twoDaysAgo,
        items: {
          create: [
            { itemType: 'TRACK', itemId: tracks[0].id, title: tracks[0].title, artistName: 'Neon Harbor', pricePaise: 1500 },
            { itemType: 'ALBUM', itemId: albums[0].id, title: albums[0].title, artistName: 'Neon Harbor', pricePaise: 19900 },
          ],
        },
      },
    });
    await prisma.order.create({
      data: {
        userId: buyer.id,
        status: 'PAID',
        totalPaise: 1800,
        provider: 'mock',
        paidAt: fiveDaysAgo,
        items: {
          create: [{ itemType: 'TRACK', itemId: tracks[1].id, title: tracks[1].title, artistName: 'Neon Harbor', pricePaise: 1800 }],
        },
      },
    });
    // Pending order -> excluded
    await prisma.order.create({
      data: {
        userId: buyer.id,
        status: 'PENDING',
        totalPaise: 50000,
        provider: 'mock',
        items: {
          create: [{ itemType: 'ALBUM', itemId: albums[1].id, title: albums[1].title, artistName: 'Neon Harbor', pricePaise: 50000 }],
        },
      },
    });
    // Older than 30 days -> excluded
    await prisma.order.create({
      data: {
        userId: buyer.id,
        status: 'PAID',
        totalPaise: 9900,
        provider: 'mock',
        paidAt: fortyDaysAgo,
        items: {
          create: [{ itemType: 'TRACK', itemId: tracks[2].id, title: tracks[2].title, artistName: 'Neon Harbor', pricePaise: 9900 }],
        },
      },
    });

    const res = await agent.get('/api/v1/admin/stats');
    expect(res.status).toBe(200);
    expect(res.body.revenuePaise).toBe(24700);
    expect(res.body.orderCount).toBe(3);
    expect(res.body.unitsSold).toBe(4);
    expect(res.body.daily).toHaveLength(30);
    expect(res.body.topItems[0].itemId).toBe(tracks[0].id);
    expect(res.body.topItems[0].units).toBe(2);

    const todayStr = todayUtc.toISOString().slice(0, 10);
    expect(res.body.daily[29]).toEqual({ date: todayStr, revenuePaise: 1500, orders: 1 });
  });
});
