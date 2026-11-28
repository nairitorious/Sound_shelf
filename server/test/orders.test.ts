import { describe, expect, it, beforeEach } from 'vitest';
import { createApp } from '../src/app';
import { prisma } from '../src/prisma';
import { createCatalogFixture, createUser, loginAs, resetDb } from './helpers';

describe('Orders & Payments API', () => {
  const app = createApp({ rateLimit: false });

  beforeEach(async () => {
    await resetDb();
  });

  it('rejects empty cart with 400 and uses DB prices ignoring client input', async () => {
    const { tracks } = await createCatalogFixture();
    const { user, password } = await createUser({ email: 'orders1@example.com' });
    const agent = await loginAs(app, user.email, password);

    const emptyOrder = await agent.post('/api/v1/orders').send({ totalPaise: 1 });
    expect(emptyOrder.status).toBe(400);

    await agent.post('/api/v1/cart/items').send({ itemType: 'TRACK', itemId: tracks[0].id });

    const created = await agent
      .post('/api/v1/orders')
      .send({ totalPaise: 1, pricePaise: 1 });
    expect(created.status).toBe(201);
    expect(created.body.order.totalPaise).toBe(tracks[0].pricePaise);
    expect(created.body.order.status).toBe('PENDING');
    expect(created.body.order.receiptNumber).toMatch(/^SS-\d{8}-[A-Z0-9]{6}$/);
    expect(created.body.payment.amountPaise).toBe(tracks[0].pricePaise);
  });

  it('returns 409 CART_CHANGED and strips owned item if cart contains already owned item', async () => {
    const { tracks } = await createCatalogFixture();
    const { user, password } = await createUser({ email: 'changed@example.com' });
    const agent = await loginAs(app, user.email, password);

    await agent.post('/api/v1/cart/items').send({ itemType: 'TRACK', itemId: tracks[0].id });

    const priorOrder = await prisma.order.create({
      data: {
        userId: user.id,
        status: 'PAID',
        totalPaise: tracks[0].pricePaise,
        provider: 'mock',
        paidAt: new Date(),
      },
    });
    await prisma.libraryItem.create({
      data: { userId: user.id, trackId: tracks[0].id, orderId: priorOrder.id },
    });

    const res = await agent.post('/api/v1/orders').send({});
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('CART_CHANGED');

    const cartRes = await agent.get('/api/v1/cart');
    expect(cartRes.body.items).toHaveLength(0);
  });

  it('grants library items (expanding albums), clears cart on success, and keeps cart on failure', async () => {
    const { albums, tracks } = await createCatalogFixture();
    const { user, password } = await createUser({ email: 'flow@example.com' });
    const agent = await loginAs(app, user.email, password);

    // Album 1 has 4 tracks
    await agent.post('/api/v1/cart/items').send({ itemType: 'ALBUM', itemId: albums[0].id });
    await agent.post('/api/v1/cart/items').send({ itemType: 'TRACK', itemId: tracks[4].id });

    const failOrder = await agent.post('/api/v1/orders').send({});
    const failVerify = await agent
      .post(`/api/v1/orders/${failOrder.body.order.id}/verify`)
      .send({ outcome: 'failure' });
    expect(failVerify.status).toBe(402);
    expect(failVerify.body.error.code).toBe('PAYMENT_FAILED');

    // Cart intact after failure
    const cartAfterFail = await agent.get('/api/v1/cart');
    expect(cartAfterFail.body.itemCount).toBe(2);

    // Verifying a FAILED order returns 409 ORDER_NOT_PENDING
    const retryFailed = await agent
      .post(`/api/v1/orders/${failOrder.body.order.id}/verify`)
      .send({ outcome: 'success' });
    expect(retryFailed.status).toBe(409);
    expect(retryFailed.body.error.code).toBe('ORDER_NOT_PENDING');

    // Create new order and succeed
    const okOrder = await agent.post('/api/v1/orders').send({});
    const okVerify = await agent
      .post(`/api/v1/orders/${okOrder.body.order.id}/verify`)
      .send({ outcome: 'success' });
    expect(okVerify.status).toBe(200);
    expect(okVerify.body.order.status).toBe('PAID');
    expect(okVerify.body.order.paidAt).toBeTruthy();

    const libCount = await prisma.libraryItem.count({ where: { userId: user.id } });
    expect(libCount).toBe(5); // 4 from album1 + 1 extra track

    const cartAfterSuccess = await agent.get('/api/v1/cart');
    expect(cartAfterSuccess.body.itemCount).toBe(0);
  });

  it('is idempotent under sequential and parallel verify calls', async () => {
    const { albums } = await createCatalogFixture();
    const { user, password } = await createUser({ email: 'concurrent@example.com' });
    const agent = await loginAs(app, user.email, password);

    await agent.post('/api/v1/cart/items').send({ itemType: 'ALBUM', itemId: albums[0].id });
    const orderRes = await agent.post('/api/v1/orders').send({});
    const orderId = orderRes.body.order.id as string;

    const [r1, r2] = await Promise.all([
      agent.post(`/api/v1/orders/${orderId}/verify`).send({ outcome: 'success' }),
      agent.post(`/api/v1/orders/${orderId}/verify`).send({ outcome: 'success' }),
    ]);

    expect(r1.status).toBe(200);
    expect(r2.status).toBe(200);
    expect(r1.body.order.paidAt).toBe(r2.body.order.paidAt);

    const third = await agent.post(`/api/v1/orders/${orderId}/verify`).send({ outcome: 'success' });
    expect(third.status).toBe(200);
    expect(third.body.order.paidAt).toBe(r1.body.order.paidAt);

    const libRows = await prisma.libraryItem.findMany({ where: { userId: user.id } });
    expect(libRows).toHaveLength(4);
  });

  it('isolates orders per user and supports partial album ownership', async () => {
    const { albums, tracks } = await createCatalogFixture();
    const { user: u1, password: p1 } = await createUser({ email: 'u1@example.com' });
    const { user: u2, password: p2 } = await createUser({ email: 'u2@example.com' });
    const agent1 = await loginAs(app, u1.email, p1);
    const agent2 = await loginAs(app, u2.email, p2);

    // u1 owns 1 track of album 0 first
    await agent1.post('/api/v1/cart/items').send({ itemType: 'TRACK', itemId: tracks[0].id });
    const o1 = await agent1.post('/api/v1/orders').send({});
    await agent1.post(`/api/v1/orders/${o1.body.order.id}/verify`).send({ outcome: 'success' });

    // Now u1 buys full album 0 (partial ownership)
    await agent1.post('/api/v1/cart/items').send({ itemType: 'ALBUM', itemId: albums[0].id });
    const o2 = await agent1.post('/api/v1/orders').send({});
    const v2 = await agent1
      .post(`/api/v1/orders/${o2.body.order.id}/verify`)
      .send({ outcome: 'success' });
    expect(v2.status).toBe(200);
    expect(await prisma.libraryItem.count({ where: { userId: u1.id } })).toBe(4);

    // u2 cannot see or verify u1's order
    const listU2 = await agent2.get('/api/v1/orders');
    expect(listU2.body.items).toHaveLength(0);

    const detailU2 = await agent2.get(`/api/v1/orders/${o1.body.order.id}`);
    expect(detailU2.status).toBe(404);

    const verifyU2 = await agent2
      .post(`/api/v1/orders/${o1.body.order.id}/verify`)
      .send({ outcome: 'success' });
    expect(verifyU2.status).toBe(404);

    const listU1 = await agent1.get('/api/v1/orders');
    expect(listU1.body.total).toBe(2);
  });
});
