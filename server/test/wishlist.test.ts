import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { createCatalogFixture, createUser, loginAs, resetDb } from './helpers';

describe('Wishlist API', () => {
  const app = createApp({ rateLimit: false });

  beforeEach(async () => {
    await resetDb();
  });

  it('requires auth and returns 404 for unknown items', async () => {
    const anon = await request(app).get('/api/v1/wishlist');
    expect(anon.status).toBe(401);

    const { user, password } = await createUser({ email: 'wish1@example.com' });
    const agent = await loginAs(app, user.email, password);

    const missing = await agent.post('/api/v1/wishlist').send({
      itemType: 'ALBUM',
      itemId: '00000000-0000-4000-8000-000000000999',
    });
    expect(missing.status).toBe(404);
  });

  it('adds and removes wishlist items idempotently and returns expected list shape', async () => {
    const { albums, tracks } = await createCatalogFixture();
    const { user, password } = await createUser({ email: 'wish2@example.com' });
    const agent = await loginAs(app, user.email, password);

    const add1 = await agent
      .post('/api/v1/wishlist')
      .send({ itemType: 'TRACK', itemId: tracks[0].id });
    expect(add1.status).toBe(204);

    // Duplicate add is idempotent
    const addDup = await agent
      .post('/api/v1/wishlist')
      .send({ itemType: 'TRACK', itemId: tracks[0].id });
    expect(addDup.status).toBe(204);

    const addAlbum = await agent
      .post('/api/v1/wishlist')
      .send({ itemType: 'ALBUM', itemId: albums[0].id });
    expect(addAlbum.status).toBe(204);

    const list = await agent.get('/api/v1/wishlist');
    expect(list.status).toBe(200);
    expect(list.body.tracks).toHaveLength(1);
    expect(list.body.tracks[0].id).toBe(tracks[0].id);
    expect(list.body.tracks[0].inWishlist).toBe(true);
    expect(list.body.albums).toHaveLength(1);
    expect(list.body.albums[0].id).toBe(albums[0].id);
    expect(list.body.albums[0].inWishlist).toBe(true);

    const del = await agent.delete(`/api/v1/wishlist/TRACK/${tracks[0].id}`);
    expect(del.status).toBe(204);

    // Duplicate delete is idempotent
    const delAgain = await agent.delete(`/api/v1/wishlist/TRACK/${tracks[0].id}`);
    expect(delAgain.status).toBe(204);

    const listAfter = await agent.get('/api/v1/wishlist');
    expect(listAfter.body.tracks).toHaveLength(0);
    expect(listAfter.body.albums).toHaveLength(1);
  });
});
