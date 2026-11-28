import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { prisma } from '../src/prisma';
import { createCatalogFixture, createUser, loginAs, resetDb } from './helpers';

describe('Cart API', () => {
  const app = createApp({ rateLimit: false });

  beforeEach(async () => {
    await resetDb();
  });

  it('rejects anonymous access to /cart with 401', async () => {
    const res = await request(app).get('/api/v1/cart');
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });

  it('resolves guest items using DB prices and ignores unknown ids', async () => {
    const { albums, tracks } = await createCatalogFixture();
    const unknownId = '00000000-0000-4000-8000-000000000999';

    const res = await request(app)
      .post('/api/v1/cart/resolve')
      .send({
        items: [
          { itemType: 'TRACK', itemId: tracks[0].id },
          { itemType: 'ALBUM', itemId: albums[1].id },
          { itemType: 'TRACK', itemId: unknownId },
          { itemType: 'TRACK', itemId: tracks[0].id },
        ],
      });

    expect(res.status).toBe(200);
    expect(res.body.itemCount).toBe(2);
    expect(res.body.totalPaise).toBe(tracks[0].pricePaise + albums[1].pricePaise);
  });

  it('adds tracks and albums, is idempotent on duplicates, and rejects unknown or owned items', async () => {
    const { albums, tracks } = await createCatalogFixture();
    const { user, password } = await createUser({ email: 'buyer@example.com' });
    const agent = await loginAs(app, user.email, password);

    const addTrack = await agent
      .post('/api/v1/cart/items')
      .send({ itemType: 'TRACK', itemId: tracks[0].id });
    expect(addTrack.status).toBe(200);
    expect(addTrack.body.itemCount).toBe(1);
    expect(addTrack.body.totalPaise).toBe(tracks[0].pricePaise);

    const dupTrack = await agent
      .post('/api/v1/cart/items')
      .send({ itemType: 'TRACK', itemId: tracks[0].id });
    expect(dupTrack.status).toBe(200);
    expect(dupTrack.body.itemCount).toBe(1);

    const addAlbum = await agent
      .post('/api/v1/cart/items')
      .send({ itemType: 'ALBUM', itemId: albums[1].id });
    expect(addAlbum.status).toBe(200);
    expect(addAlbum.body.itemCount).toBe(2);
    expect(addAlbum.body.totalPaise).toBe(tracks[0].pricePaise + albums[1].pricePaise);

    const missingRes = await agent
      .post('/api/v1/cart/items')
      .send({ itemType: 'TRACK', itemId: '00000000-0000-4000-8000-000000000999' });
    expect(missingRes.status).toBe(404);

    // Mark tracks[1] as owned
    const order = await prisma.order.create({
      data: { userId: user.id, status: 'PAID', totalPaise: tracks[1].pricePaise, provider: 'mock', paidAt: new Date() },
    });
    await prisma.libraryItem.create({
      data: { userId: user.id, trackId: tracks[1].id, orderId: order.id },
    });

    const ownedTrackRes = await agent
      .post('/api/v1/cart/items')
      .send({ itemType: 'TRACK', itemId: tracks[1].id });
    expect(ownedTrackRes.status).toBe(409);
    expect(ownedTrackRes.body.error.code).toBe('ALREADY_OWNED');
  });

  it('prevents removing another user cart item and merges valid non-owned items', async () => {
    const { albums, tracks } = await createCatalogFixture();
    const { user: u1, password: p1 } = await createUser({ email: 'u1@example.com' });
    const { user: u2, password: p2 } = await createUser({ email: 'u2@example.com' });
    const agent1 = await loginAs(app, u1.email, p1);
    const agent2 = await loginAs(app, u2.email, p2);

    const added = await agent1
      .post('/api/v1/cart/items')
      .send({ itemType: 'TRACK', itemId: tracks[0].id });
    const itemId = added.body.items[0].id;

    const hijack = await agent2.delete(`/api/v1/cart/items/${itemId}`);
    expect(hijack.status).toBe(404);

    const order = await prisma.order.create({
      data: { userId: u2.id, status: 'PAID', totalPaise: tracks[0].pricePaise, provider: 'mock', paidAt: new Date() },
    });
    await prisma.libraryItem.create({
      data: { userId: u2.id, trackId: tracks[0].id, orderId: order.id },
    });

    const merged = await agent2.post('/api/v1/cart/merge').send({
      items: [
        { itemType: 'TRACK', itemId: tracks[0].id }, // owned -> skipped
        { itemType: 'ALBUM', itemId: albums[2].id }, // valid -> added
        { itemType: 'TRACK', itemId: '00000000-0000-4000-8000-000000000999' }, // unknown -> skipped
      ],
    });
    expect(merged.status).toBe(200);
    expect(merged.body.itemCount).toBe(1);
    expect(merged.body.items[0].itemId).toBe(albums[2].id);
    expect(merged.body.totalPaise).toBe(albums[2].pricePaise);
  });
});
