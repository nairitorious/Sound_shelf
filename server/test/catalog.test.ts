import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { prisma } from '../src/prisma';
import { createCatalogFixture, createUser, loginAs, resetDb } from './helpers';

function assertNoSensitiveKeys(obj: unknown, path = 'root'): void {
  if (obj === null || typeof obj !== 'object') return;
  if (Array.isArray(obj)) {
    obj.forEach((item, idx) => assertNoSensitiveKeys(item, `${path}[${idx}]`));
    return;
  }
  for (const [key, value] of Object.entries(obj as Record<string, unknown>)) {
    expect(key, `Unexpected sensitive key "${key}" at ${path}`).not.toBe('masterKey');
    expect(key, `Unexpected sensitive key "${key}" at ${path}`).not.toBe('passwordHash');
    assertNoSensitiveKeys(value, `${path}.${key}`);
  }
}

describe('Catalog API', () => {
  const app = createApp({ rateLimit: false });

  beforeEach(async () => {
    await resetDb();
  });

  it('lists distinct genres alphabetically', async () => {
    await createCatalogFixture();
    const res = await request(app).get('/api/v1/genres');
    expect(res.status).toBe(200);
    expect(res.body.items).toEqual(['Ambient', 'Electronic', 'Rock']);
  });

  it('paginates albums and rejects limit > 50', async () => {
    await createCatalogFixture();

    const page1 = await request(app).get('/api/v1/albums?page=1&limit=2');
    expect(page1.status).toBe(200);
    expect(page1.body.items).toHaveLength(2);
    expect(page1.body.page).toBe(1);
    expect(page1.body.limit).toBe(2);
    expect(page1.body.total).toBe(3);
    assertNoSensitiveKeys(page1.body);

    const tooLarge = await request(app).get('/api/v1/albums?limit=51');
    expect(tooLarge.status).toBe(400);
    expect(tooLarge.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('filters albums by genre and featured, and supports every sort option', async () => {
    await createCatalogFixture();

    const byGenre = await request(app).get('/api/v1/albums?genre=Rock');
    expect(byGenre.status).toBe(200);
    expect(byGenre.body.items).toHaveLength(1);
    expect(byGenre.body.items[0].title).toBe('Electric Rivers');

    const featured = await request(app).get('/api/v1/albums?featured=true');
    expect(featured.status).toBe(200);
    expect(featured.body.items).toHaveLength(2);

    const newest = await request(app).get('/api/v1/albums?sort=newest');
    expect(newest.body.items.map((a: { title: string }) => a.title)).toEqual([
      'Electric Rivers',
      'Midnight Signals',
      'Silent Gardens',
    ]);

    const priceAsc = await request(app).get('/api/v1/albums?sort=price_asc');
    expect(priceAsc.body.items.map((a: { pricePaise: number }) => a.pricePaise)).toEqual([
      14900, 19900, 24900,
    ]);

    const priceDesc = await request(app).get('/api/v1/albums?sort=price_desc');
    expect(priceDesc.body.items.map((a: { pricePaise: number }) => a.pricePaise)).toEqual([
      24900, 19900, 14900,
    ]);

    const titleSort = await request(app).get('/api/v1/albums?sort=title');
    expect(titleSort.body.items.map((a: { title: string }) => a.title)).toEqual([
      'Electric Rivers',
      'Midnight Signals',
      'Silent Gardens',
    ]);
  });

  it('returns album detail with tracks sorted by trackNo and no sensitive fields', async () => {
    const { albums } = await createCatalogFixture();
    const res = await request(app).get(`/api/v1/albums/${albums[0].id}`);

    expect(res.status).toBe(200);
    expect(res.body.id).toBe(albums[0].id);
    expect(res.body.tracks.map((t: { trackNo: number }) => t.trackNo)).toEqual([1, 2, 3, 4]);
    assertNoSensitiveKeys(res.body);
  });

  it('validates ids and returns 404 for unknown uuids and 400 for malformed ids', async () => {
    const unknownUuid = '00000000-0000-4000-8000-000000000999';

    for (const path of [`/api/v1/albums/${unknownUuid}`, `/api/v1/tracks/${unknownUuid}`, `/api/v1/artists/${unknownUuid}`]) {
      const res = await request(app).get(path);
      expect(res.status).toBe(404);
      expect(res.body.error.code).toBe('NOT_FOUND');
    }

    for (const path of ['/api/v1/albums/not-a-uuid', '/api/v1/tracks/123', '/api/v1/artists/bad']) {
      const res = await request(app).get(path);
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    }
  });

  it('filters tracks, checks minPrice > maxPrice -> 400, and serves track and artist endpoints', async () => {
    const { artists, tracks } = await createCatalogFixture();

    const invalidPrice = await request(app).get('/api/v1/tracks?minPrice=3000&maxPrice=1000');
    expect(invalidPrice.status).toBe(400);
    expect(invalidPrice.body.error.code).toBe('VALIDATION_ERROR');

    const tracksRes = await request(app).get('/api/v1/tracks?minPrice=1800&maxPrice=2100&sort=price_asc');
    expect(tracksRes.status).toBe(200);
    expect(tracksRes.body.items.every((t: { pricePaise: number }) => t.pricePaise >= 1800 && t.pricePaise <= 2100)).toBe(true);
    assertNoSensitiveKeys(tracksRes.body);

    const trackDetail = await request(app).get(`/api/v1/tracks/${tracks[0].id}`);
    expect(trackDetail.status).toBe(200);
    expect(trackDetail.body.id).toBe(tracks[0].id);
    assertNoSensitiveKeys(trackDetail.body);

    const artistDetail = await request(app).get(`/api/v1/artists/${artists[0].id}`);
    expect(artistDetail.status).toBe(200);
    expect(artistDetail.body.artist.name).toBe('Neon Harbor');
    expect(artistDetail.body.albums).toHaveLength(2);
    expect(artistDetail.body.popularTracks).toHaveLength(5);
    assertNoSensitiveKeys(artistDetail.body);
  });

  it('returns ownership and wishlist flags per user and defaults to false/0 for anonymous', async () => {
    const { albums, tracks } = await createCatalogFixture();
    const { user: owner, password: ownerPassword } = await createUser({ email: 'owner@example.com' });
    const { user: other, password: otherPassword } = await createUser({ email: 'other@example.com' });

    const order = await prisma.order.create({
      data: {
        userId: owner.id,
        status: 'PAID',
        totalPaise: tracks[0].pricePaise,
        provider: 'mock',
        paidAt: new Date(),
      },
    });
    await prisma.libraryItem.create({
      data: { userId: owner.id, trackId: tracks[0].id, orderId: order.id },
    });
    await prisma.wishlistItem.create({
      data: { userId: owner.id, itemType: 'ALBUM', itemId: albums[0].id },
    });

    const anonTrack = await request(app).get(`/api/v1/tracks/${tracks[0].id}`);
    expect(anonTrack.body.owned).toBe(false);
    expect(anonTrack.body.inWishlist).toBe(false);

    const ownerAgent = await loginAs(app, owner.email, ownerPassword);
    const ownerTrack = await ownerAgent.get(`/api/v1/tracks/${tracks[0].id}`);
    expect(ownerTrack.body.owned).toBe(true);

    const ownerAlbum = await ownerAgent.get(`/api/v1/albums/${albums[0].id}`);
    expect(ownerAlbum.body.ownedTrackCount).toBe(1);
    expect(ownerAlbum.body.inWishlist).toBe(true);
    expect(ownerAlbum.body.tracks[0].owned).toBe(true);
    expect(ownerAlbum.body.tracks[1].owned).toBe(false);

    const ownerSearch = await ownerAgent.get('/api/v1/search?q=neon');
    expect(ownerSearch.body.tracks.find((t: { id: string }) => t.id === tracks[0].id)?.owned).toBe(true);

    const otherAgent = await loginAs(app, other.email, otherPassword);
    const otherTrack = await otherAgent.get(`/api/v1/tracks/${tracks[0].id}`);
    expect(otherTrack.body.owned).toBe(false);
    const otherAlbum = await otherAgent.get(`/api/v1/albums/${albums[0].id}`);
    expect(otherAlbum.body.ownedTrackCount).toBe(0);
    expect(otherAlbum.body.inWishlist).toBe(false);
  });
});
