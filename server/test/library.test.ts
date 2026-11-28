import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { config } from '../src/config';
import { prisma } from '../src/prisma';
import { deleteObject, putObject } from '../src/storage';
import { createCatalogFixture, createUser, loginAs, resetDb } from './helpers';

describe('Library & Downloads API', () => {
  const app = createApp({ rateLimit: false });
  const uploadedKeys: string[] = [];

  beforeEach(async () => {
    await resetDb();
  });

  afterEach(async () => {
    while (uploadedKeys.length > 0) {
      const key = uploadedKeys.pop()!;
      await deleteObject(config.S3_BUCKET_PRIVATE, key).catch(() => {});
    }
  });

  it('denies unowned downloads with 403 NOT_OWNED and blocks other users', async () => {
    const { tracks } = await createCatalogFixture();
    const { user: u1, password: p1 } = await createUser({ email: 'lib1@example.com' });
    const { user: u2, password: p2 } = await createUser({ email: 'lib2@example.com' });

    const agent1 = await loginAs(app, u1.email, p1);
    const agent2 = await loginAs(app, u2.email, p2);

    const notOwned = await agent1.post(`/api/v1/library/${tracks[0].id}/download`);
    expect(notOwned.status).toBe(403);
    expect(notOwned.body.error.code).toBe('NOT_OWNED');

    const order = await prisma.order.create({
      data: { userId: u1.id, status: 'PAID', totalPaise: tracks[0].pricePaise, provider: 'mock', paidAt: new Date() },
    });
    await prisma.libraryItem.create({
      data: { userId: u1.id, trackId: tracks[0].id, orderId: order.id },
    });

    const otherAttempt = await agent2.post(`/api/v1/library/${tracks[0].id}/download`);
    expect(otherAttempt.status).toBe(403);
    expect(otherAttempt.body.error.code).toBe('NOT_OWNED');
  });

  it('lists library items, returns working presigned URL, blocks unsigned GET, and enforces limit', async () => {
    const { tracks } = await createCatalogFixture();
    const track = tracks[0];
    const audioBytes = Buffer.from('ID3-test-mp3-audio-payload');
    await putObject(config.S3_BUCKET_PRIVATE, track.masterKey!, audioBytes, 'audio/mpeg');
    uploadedKeys.push(track.masterKey!);

    const { user, password } = await createUser({ email: 'dl@example.com' });
    const agent = await loginAs(app, user.email, password);

    const order = await prisma.order.create({
      data: { userId: user.id, status: 'PAID', totalPaise: track.pricePaise, provider: 'mock', paidAt: new Date() },
    });
    await prisma.libraryItem.create({
      data: { userId: user.id, trackId: track.id, orderId: order.id },
    });

    const listRes = await agent.get('/api/v1/library');
    expect(listRes.status).toBe(200);
    expect(listRes.body.items).toHaveLength(1);
    expect(listRes.body.items[0].downloadsUsed).toBe(0);
    expect(listRes.body.items[0].downloadsRemaining).toBe(config.DOWNLOAD_LIMIT);

    // Unsigned private bucket request returns 403
    const unsigned = await fetch(`${config.S3_ENDPOINT}/${config.S3_BUCKET_PRIVATE}/${track.masterKey}`);
    expect(unsigned.status).toBe(403);

    // First download
    const dl1 = await agent.post(`/api/v1/library/${track.id}/download`);
    expect(dl1.status).toBe(200);
    expect(dl1.body.expiresInSeconds).toBe(config.DOWNLOAD_URL_TTL_SECONDS);
    expect(dl1.body.downloadsRemaining).toBe(config.DOWNLOAD_LIMIT - 1);

    const signedFetch = await fetch(dl1.body.url);
    expect(signedFetch.status).toBe(200);
    expect(signedFetch.headers.get('content-disposition')).toContain('attachment');
    const fetchedBuf = Buffer.from(await signedFetch.arrayBuffer());
    expect(fetchedBuf.toString('utf8')).toBe(audioBytes.toString('utf8'));

    // Exhaust remaining 4 downloads
    for (let i = 2; i <= config.DOWNLOAD_LIMIT; i++) {
      const res = await agent.post(`/api/v1/library/${track.id}/download`);
      expect(res.status).toBe(200);
      expect(res.body.downloadsRemaining).toBe(config.DOWNLOAD_LIMIT - i);
    }

    // 6th download -> 403 DOWNLOAD_LIMIT_REACHED
    const sixth = await agent.post(`/api/v1/library/${track.id}/download`);
    expect(sixth.status).toBe(403);
    expect(sixth.body.error.code).toBe('DOWNLOAD_LIMIT_REACHED');
  });

  it('never exceeds download limit when 8 requests are fired in parallel', async () => {
    const { tracks } = await createCatalogFixture();
    const track = tracks[0];
    const { user, password } = await createUser({ email: 'parallel-dl@example.com' });
    const agent = await loginAs(app, user.email, password);

    const order = await prisma.order.create({
      data: { userId: user.id, status: 'PAID', totalPaise: track.pricePaise, provider: 'mock', paidAt: new Date() },
    });
    await prisma.libraryItem.create({
      data: { userId: user.id, trackId: track.id, orderId: order.id },
    });

    const responses = await Promise.all(
      Array.from({ length: 8 }, () => agent.post(`/api/v1/library/${track.id}/download`)),
    );

    const successes = responses.filter((r) => r.status === 200);
    const rejections = responses.filter((r) => r.status === 403);
    expect(successes).toHaveLength(config.DOWNLOAD_LIMIT);
    expect(rejections).toHaveLength(3);
    for (const r of rejections) {
      expect(r.body.error.code).toBe('DOWNLOAD_LIMIT_REACHED');
    }

    const row = await prisma.libraryItem.findUniqueOrThrow({
      where: { userId_trackId: { userId: user.id, trackId: track.id } },
    });
    expect(row.downloadCount).toBe(config.DOWNLOAD_LIMIT);
  });
});
