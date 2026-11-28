import { randomUUID } from 'node:crypto';
import type { Role } from '@prisma/client';
import bcrypt from 'bcryptjs';
import type { Express } from 'express';
import request from 'supertest';
import { prisma } from '../src/prisma';

export async function resetDb(): Promise<void> {
  await prisma.$executeRawUnsafe(
    'TRUNCATE TABLE "WishlistItem","LibraryItem","OrderItem","Order","CartItem","Cart","User","Artist","Album","Track" RESTART IDENTITY CASCADE',
  );
}

export async function createUser(
  overrides: {
    email?: string;
    password?: string;
    name?: string;
    role?: Role;
  } = {},
) {
  const email = (overrides.email ?? `user-${randomUUID().slice(0, 8)}@test.local`).toLowerCase();
  const password = overrides.password ?? 'Password123';
  const name = overrides.name ?? 'Test User';
  const role = overrides.role ?? 'USER';
  const passwordHash = await bcrypt.hash(password, 4);

  const user = await prisma.user.create({
    data: { email, passwordHash, name, role },
  });

  return { user, password };
}

export async function loginAs(app: Express, email: string, password: string) {
  const agent = request.agent(app);
  const res = await agent.post('/api/v1/auth/login').send({ email, password });
  if (res.status !== 200) {
    throw new Error(`loginAs failed with status ${res.status}: ${JSON.stringify(res.body)}`);
  }
  return agent;
}

export async function createCatalogFixture() {
  const artist1 = await prisma.artist.create({
    data: { name: 'Neon Harbor', bio: 'Synth rock band' },
  });
  const artist2 = await prisma.artist.create({
    data: { name: 'Glass Orchard', bio: 'Ambient project' },
  });

  const album1 = await prisma.album.create({
    data: {
      artistId: artist1.id,
      title: 'Electric Rivers',
      genre: 'Rock',
      releaseDate: new Date('2025-03-01T00:00:00Z'),
      pricePaise: 19900,
      coverKey: 'covers/fixture-1.svg',
      featured: true,
    },
  });

  const album2 = await prisma.album.create({
    data: {
      artistId: artist1.id,
      title: 'Midnight Signals',
      genre: 'Electronic',
      releaseDate: new Date('2025-02-01T00:00:00Z'),
      pricePaise: 14900,
      coverKey: 'covers/fixture-2.svg',
      featured: false,
    },
  });

  const album3 = await prisma.album.create({
    data: {
      artistId: artist2.id,
      title: 'Silent Gardens',
      genre: 'Ambient',
      releaseDate: new Date('2025-01-15T00:00:00Z'),
      pricePaise: 24900,
      coverKey: 'covers/fixture-3.svg',
      featured: true,
    },
  });

  const trackData = [
    { albumId: album1.id, artistId: artist1.id, title: 'Neon', trackNo: 1, genre: 'Rock', pricePaise: 1500 },
    { albumId: album1.id, artistId: artist1.id, title: 'Neon Tide', trackNo: 2, genre: 'Rock', pricePaise: 1800 },
    { albumId: album1.id, artistId: artist1.id, title: 'Blue Neon', trackNo: 3, genre: 'Rock', pricePaise: 2000 },
    { albumId: album1.id, artistId: artist1.id, title: 'Harbor Lights', trackNo: 4, genre: 'Rock', pricePaise: 2200 },
    { albumId: album2.id, artistId: artist1.id, title: 'Pulse Wave', trackNo: 1, genre: 'Electronic', pricePaise: 1600 },
    { albumId: album2.id, artistId: artist1.id, title: 'Signal Drift', trackNo: 2, genre: 'Electronic', pricePaise: 1900 },
    { albumId: album2.id, artistId: artist1.id, title: 'Static Bloom', trackNo: 3, genre: 'Electronic', pricePaise: 2100 },
    { albumId: album3.id, artistId: artist2.id, title: 'Moss Canopy', trackNo: 1, genre: 'Ambient', pricePaise: 1700 },
    { albumId: album3.id, artistId: artist2.id, title: 'Rain Echoes', trackNo: 2, genre: 'Ambient', pricePaise: 2300 },
    { albumId: album3.id, artistId: artist2.id, title: 'Still Horizon', trackNo: 3, genre: 'Ambient', pricePaise: 2500 },
  ];

  const tracks = [];
  for (const item of trackData) {
    const id = randomUUID();
    const track = await prisma.track.create({
      data: {
        id,
        albumId: item.albumId,
        artistId: item.artistId,
        title: item.title,
        trackNo: item.trackNo,
        durationSec: 40,
        genre: item.genre,
        pricePaise: item.pricePaise,
        previewKey: `previews/${id}.mp3`,
        masterKey: `masters/${id}.mp3`,
      },
    });
    tracks.push(track);
  }

  return {
    artists: [artist1, artist2],
    albums: [album1, album2, album3],
    tracks,
  };
}
