import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { createCatalogFixture, resetDb } from './helpers';

describe('Search API', () => {
  const app = createApp({ rateLimit: false });

  beforeEach(async () => {
    await resetDb();
  });

  it('rejects missing or blank search query with 400', async () => {
    for (const url of ['/api/v1/search', '/api/v1/search?q=', '/api/v1/search?q=%20%20%20']) {
      const res = await request(app).get(url);
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    }
  });

  it('is case-insensitive, matches artist name, and ranks exact > starts-with > contains', async () => {
    await createCatalogFixture();

    const res = await request(app).get('/api/v1/search?q=NEON');
    expect(res.status).toBe(200);

    expect(res.body.artists.map((a: { name: string }) => a.name)).toEqual(['Neon Harbor']);
    expect(res.body.albums.map((a: { title: string }) => a.title)).toEqual([
      'Electric Rivers',
      'Midnight Signals',
    ]);

    const titles = res.body.tracks.map((t: { title: string }) => t.title);
    expect(titles[0]).toBe('Neon'); // exact match
    expect(titles[1]).toBe('Neon Tide'); // starts-with
    expect(titles[2]).toBe('Blue Neon'); // contains in title
    expect(titles.slice(3)).toContain('Harbor Lights'); // matched via artist Neon Harbor
  });

  it('applies genre and price filters to tracks and albums only', async () => {
    await createCatalogFixture();

    const res = await request(app).get('/api/v1/search?q=neon&genre=Electronic&minPrice=1600&maxPrice=2000');
    expect(res.status).toBe(200);
    expect(res.body.tracks.map((t: { title: string }) => t.title)).toEqual([
      'Pulse Wave',
      'Signal Drift',
    ]);
    expect(res.body.albums).toEqual([]); // Midnight Signals is 14900, outside maxPrice=2000
    expect(res.body.artists.map((a: { name: string }) => a.name)).toEqual(['Neon Harbor']);
  });
});
