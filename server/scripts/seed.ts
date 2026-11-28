import { createHash } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { config } from '../src/config';
import { prisma } from '../src/prisma';
import { objectExists, putObject } from '../src/storage';
import { generateTrackAudio } from './audio';
import { generateAlbumCoverSvg } from './cover';

const ARTISTS: { name: string; bio: string }[] = [
  {
    name: 'Neon Harbor',
    bio: 'Coastal synth-rock quartet blending driving basslines with shimmering nocturnal guitars.',
  },
  {
    name: 'Velvet Static',
    bio: 'Dream-pop duo crafting hazy analog melodies and crisp modern rhythms.',
  },
  {
    name: 'Marigold Lane',
    bio: 'Warm brass and acoustic grooves rooted in late-night club sessions.',
  },
  {
    name: 'Orbit & Ember',
    bio: 'Electronic producers pairing modular textures with propulsive club percussion.',
  },
  {
    name: 'Quiet Monsoon',
    bio: 'Story-driven lyricism over dusty boom-bap drums and soulful keys.',
  },
  {
    name: 'Saffron Circuit',
    bio: 'Contemporary chamber ensemble reimagining classical motifs with minimal electronics.',
  },
  {
    name: 'Midnight Rickshaw',
    bio: 'High-energy indie outfit known for hook-laden riffs and restless tempo shifts.',
  },
  {
    name: 'Glass Orchard',
    bio: 'Ambient composer sculpting slow-blooming harmonic drones and field recordings.',
  },
  {
    name: 'Tidal Rooms',
    bio: 'Alternative rock trio balancing raw distortion with wide, melodic choruses.',
  },
  {
    name: 'Copper Skyline',
    bio: 'Sunlit pop collective writing upbeat anthems for long highway drives.',
  },
  {
    name: 'Lunar Bazaar',
    bio: 'Modal jazz collective weaving upright bass, vibraphone, and syncopated percussion.',
  },
  {
    name: 'Ivory Compass',
    bio: 'Widescreen electronic project merging arpeggiated synths with cinematic percussion.',
  },
];

const GENRES = [
  'Rock',
  'Pop',
  'Jazz',
  'Electronic',
  'Hip-Hop',
  'Classical',
  'Indie',
  'Ambient',
] as const;

const ADJECTIVES = [
  'Golden',
  'Silent',
  'Electric',
  'Velvet',
  'Crimson',
  'Distant',
  'Amber',
  'Silver',
  'Hollow',
  'Floating',
  'Lucid',
  'Midnight',
  'Paper',
  'Restless',
  'Solar',
  'Wandering',
];

const NOUNS = [
  'Rivers',
  'Signals',
  'Gardens',
  'Mirrors',
  'Bridges',
  'Lanterns',
  'Echoes',
  'Horizons',
  'Waves',
  'Shadows',
  'Windows',
  'Trails',
  'Harbors',
  'Orbits',
  'Letters',
  'Static',
];

function mulberry32(seed: number): () => number {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

function deterministicUuid(tag: string): string {
  const bytes = createHash('sha256').update(`soundshelf:${tag}`).digest();
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = bytes.subarray(0, 16).toString('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

async function runPool<T>(
  items: T[],
  concurrency: number,
  worker: (item: T) => Promise<void>,
): Promise<void> {
  let cursor = 0;
  const workers = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (cursor < items.length) {
      const idx = cursor++;
      await worker(items[idx]);
    }
  });
  await Promise.all(workers);
}

async function main() {
  const force = process.argv.includes('--force');
  const rng = mulberry32(0x534f554e);
  const randInt = (min: number, max: number) => Math.floor(rng() * (max - min + 1)) + min;

  // Clear purchase and catalog rows in FK-safe order (keep Users intact)
  await prisma.wishlistItem.deleteMany();
  await prisma.libraryItem.deleteMany();
  await prisma.orderItem.deleteMany();
  await prisma.order.deleteMany();
  await prisma.cartItem.deleteMany();
  await prisma.cart.deleteMany();
  await prisma.track.deleteMany();
  await prisma.album.deleteMany();
  await prisma.artist.deleteMany();

  // Upsert demo accounts
  const adminHash = await bcrypt.hash('Admin@12345', 12);
  const demoHash = await bcrypt.hash('Demo@12345', 12);

  await prisma.user.upsert({
    where: { email: 'admin@soundshelf.test' },
    update: { name: 'Admin', role: 'ADMIN', passwordHash: adminHash },
    create: {
      id: deterministicUuid('user:admin'),
      email: 'admin@soundshelf.test',
      name: 'Admin',
      role: 'ADMIN',
      passwordHash: adminHash,
    },
  });

  await prisma.user.upsert({
    where: { email: 'demo@soundshelf.test' },
    update: { name: 'Demo Listener', role: 'USER', passwordHash: demoHash },
    create: {
      id: deterministicUuid('user:demo'),
      email: 'demo@soundshelf.test',
      name: 'Demo Listener',
      role: 'USER',
      passwordHash: demoHash,
    },
  });

  const artistRecords = ARTISTS.map((a, idx) => ({
    id: deterministicUuid(`artist:${idx}`),
    name: a.name,
    bio: a.bio,
    genre: GENRES[idx % GENRES.length],
  }));

  await prisma.artist.createMany({
    data: artistRecords.map(({ id, name, bio }) => ({ id, name, bio })),
  });

  const usedAlbumTitles = new Set<string>();
  const pickCombo = (exclude: Set<string>): string => {
    for (let attempt = 0; attempt < 500; attempt++) {
      const adj = ADJECTIVES[randInt(0, ADJECTIVES.length - 1)];
      const noun = NOUNS[randInt(0, NOUNS.length - 1)];
      const title = `${adj} ${noun}`;
      if (!exclude.has(title)) {
        exclude.add(title);
        return title;
      }
    }
    throw new Error('Could not generate unique title');
  };

  interface PlannedAlbum {
    id: string;
    albumIndex: number;
    artistId: string;
    artistName: string;
    title: string;
    genre: string;
    releaseDate: Date;
    pricePaise: number;
    coverKey: string;
    featured: boolean;
  }

  interface PlannedTrack {
    id: string;
    trackIndex: number;
    albumId: string;
    artistId: string;
    title: string;
    trackNo: number;
    durationSec: number;
    genre: string;
    pricePaise: number;
    previewKey: string;
    masterKey: string;
  }

  const albums: PlannedAlbum[] = [];
  const tracks: PlannedTrack[] = [];

  let albumIndex = 0;
  let trackIndex = 0;

  for (let artistIdx = 0; artistIdx < artistRecords.length; artistIdx++) {
    const artist = artistRecords[artistIdx];
    const albumCount = artistIdx === artistRecords.length - 1 ? 3 : 2;

    for (let localIdx = 0; localIdx < albumCount; localIdx++) {
      const albumId = deterministicUuid(`album:${albumIndex}`);
      const albumTitle = pickCombo(usedAlbumTitles);
      const releaseDate = new Date(Date.UTC(2025, 0, 15 + 24 * albumIndex));
      const albumPricePaise = randInt(149, 249) * 100;
      const coverKey = `covers/${albumId}.svg`;
      const featured = artistIdx < 6 && localIdx === 0;

      albums.push({
        id: albumId,
        albumIndex,
        artistId: artist.id,
        artistName: artist.name,
        title: albumTitle,
        genre: artist.genre,
        releaseDate,
        pricePaise: albumPricePaise,
        coverKey,
        featured,
      });

      const usedTrackTitles = new Set<string>([albumTitle]);
      for (let trackNo = 1; trackNo <= 8; trackNo++) {
        const trackId = deterministicUuid(`track:${trackIndex}`);
        const trackTitle = pickCombo(usedTrackTitles);
        const trackPricePaise = randInt(15, 25) * 100;

        tracks.push({
          id: trackId,
          trackIndex,
          albumId,
          artistId: artist.id,
          title: trackTitle,
          trackNo,
          durationSec: 40,
          genre: artist.genre,
          pricePaise: trackPricePaise,
          previewKey: `previews/${trackId}.mp3`,
          masterKey: `masters/${trackId}.mp3`,
        });

        trackIndex++;
      }

      albumIndex++;
    }
  }

  await prisma.album.createMany({
    data: albums.map(
      ({ id, artistId, title, genre, releaseDate, pricePaise, coverKey, featured }) => ({
        id,
        artistId,
        title,
        genre,
        releaseDate,
        pricePaise,
        coverKey,
        featured,
      }),
    ),
  });

  await prisma.track.createMany({
    data: tracks.map(
      ({
        id,
        albumId,
        artistId,
        title,
        trackNo,
        durationSec,
        genre,
        pricePaise,
        previewKey,
        masterKey,
      }) => ({
        id,
        albumId,
        artistId,
        title,
        trackNo,
        durationSec,
        genre,
        pricePaise,
        previewKey,
        masterKey,
      }),
    ),
  });

  let createdObjects = 0;
  let skippedObjects = 0;

  await runPool(albums, 4, async (album) => {
    const exists = !force && (await objectExists(config.S3_BUCKET_PUBLIC, album.coverKey));
    if (exists) {
      skippedObjects++;
      return;
    }
    const svg = generateAlbumCoverSvg(album.albumIndex, album.title, album.artistName);
    await putObject(config.S3_BUCKET_PUBLIC, album.coverKey, svg, 'image/svg+xml');
    createdObjects++;
  });

  await runPool(tracks, 4, async (track) => {
    const [masterExists, previewExists] = force
      ? [false, false]
      : await Promise.all([
          objectExists(config.S3_BUCKET_PRIVATE, track.masterKey),
          objectExists(config.S3_BUCKET_PUBLIC, track.previewKey),
        ]);

    if (masterExists && previewExists) {
      skippedObjects += 2;
      return;
    }

    const { masterBuffer, previewBuffer } = await generateTrackAudio(track.trackIndex);

    if (!masterExists) {
      await putObject(config.S3_BUCKET_PRIVATE, track.masterKey, masterBuffer, 'audio/mpeg');
      createdObjects++;
    } else {
      skippedObjects++;
    }

    if (!previewExists) {
      await putObject(config.S3_BUCKET_PUBLIC, track.previewKey, previewBuffer, 'audio/mpeg');
      createdObjects++;
    } else {
      skippedObjects++;
    }
  });

  const userCount = await prisma.user.count();

  console.log(
    `Seeded ${artistRecords.length} artists, ${albums.length} albums, ${tracks.length} tracks, ${userCount} users.`,
  );
  console.log(`Storage objects: ${createdObjects} created, ${skippedObjects} skipped.`);
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
