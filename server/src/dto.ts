import type { Role } from '@prisma/client';
import { publicUrl } from './storage';

export interface UserDTO {
  id: string;
  email: string;
  name: string;
  role: 'USER' | 'ADMIN';
}

export interface ArtistRef {
  id: string;
  name: string;
}

export interface ArtistDTO {
  id: string;
  name: string;
  bio: string;
  imageUrl: string | null;
}

export interface AlbumSummaryDTO {
  id: string;
  title: string;
  coverUrl: string;
  genre: string;
  releaseDate: string;
  pricePaise: number;
  trackCount: number;
  featured: boolean;
  artist: ArtistRef;
  ownedTrackCount: number;
  inWishlist: boolean;
}

export interface TrackDTO {
  id: string;
  title: string;
  trackNo: number;
  durationSec: number;
  genre: string;
  pricePaise: number;
  previewUrl: string | null;
  album: {
    id: string;
    title: string;
    coverUrl: string;
  };
  artist: ArtistRef;
  owned: boolean;
  inWishlist: boolean;
}

export interface AlbumDetailDTO extends AlbumSummaryDTO {
  tracks: TrackDTO[];
}

export interface CartItemDTO {
  id: string;
  itemType: 'TRACK' | 'ALBUM';
  itemId: string;
  title: string;
  artistName: string;
  coverUrl: string;
  pricePaise: number;
}

export interface CartDTO {
  items: CartItemDTO[];
  totalPaise: number;
  itemCount: number;
}

export interface OrderItemDTO {
  itemType: 'TRACK' | 'ALBUM';
  itemId: string;
  title: string;
  artistName: string;
  pricePaise: number;
}

export interface OrderDTO {
  id: string;
  receiptNumber: string;
  status: 'PENDING' | 'PAID' | 'FAILED';
  totalPaise: number;
  currency: 'INR';
  createdAt: string;
  paidAt: string | null;
  provider: string;
  items: OrderItemDTO[];
}

export interface Paged<T> {
  items: T[];
  page: number;
  limit: number;
  total: number;
}

export function toUserDTO(user: {
  id: string;
  email: string;
  name: string;
  role: Role;
}): UserDTO {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
  };
}

export function toArtistDTO(artist: {
  id: string;
  name: string;
  bio: string;
  imageKey: string | null;
}): ArtistDTO {
  return {
    id: artist.id,
    name: artist.name,
    bio: artist.bio,
    imageUrl: artist.imageKey ? publicUrl(artist.imageKey) : null,
  };
}

export function toAlbumSummaryDTO(
  album: {
    id: string;
    title: string;
    coverKey: string;
    genre: string;
    releaseDate: Date;
    pricePaise: number;
    featured: boolean;
    artist: { id: string; name: string };
    _count?: { tracks: number };
    tracks?: unknown[];
  },
  viewer?: { ownedTrackCount?: number; inWishlist?: boolean },
): AlbumSummaryDTO {
  return {
    id: album.id,
    title: album.title,
    coverUrl: publicUrl(album.coverKey),
    genre: album.genre,
    releaseDate: album.releaseDate.toISOString(),
    pricePaise: album.pricePaise,
    trackCount: album._count?.tracks ?? album.tracks?.length ?? 0,
    featured: album.featured,
    artist: {
      id: album.artist.id,
      name: album.artist.name,
    },
    ownedTrackCount: viewer?.ownedTrackCount ?? 0,
    inWishlist: viewer?.inWishlist ?? false,
  };
}

export function toTrackDTO(
  track: {
    id: string;
    title: string;
    trackNo: number;
    durationSec: number;
    genre: string;
    pricePaise: number;
    previewKey: string | null;
    album: { id: string; title: string; coverKey: string };
    artist: { id: string; name: string };
  },
  viewer?: { owned?: boolean; inWishlist?: boolean },
): TrackDTO {
  return {
    id: track.id,
    title: track.title,
    trackNo: track.trackNo,
    durationSec: track.durationSec,
    genre: track.genre,
    pricePaise: track.pricePaise,
    previewUrl: track.previewKey ? publicUrl(track.previewKey) : null,
    album: {
      id: track.album.id,
      title: track.album.title,
      coverUrl: publicUrl(track.album.coverKey),
    },
    artist: {
      id: track.artist.id,
      name: track.artist.name,
    },
    owned: viewer?.owned ?? false,
    inWishlist: viewer?.inWishlist ?? false,
  };
}

export function toAlbumDetailDTO(
  album: {
    id: string;
    title: string;
    coverKey: string;
    genre: string;
    releaseDate: Date;
    pricePaise: number;
    featured: boolean;
    artist: { id: string; name: string };
    tracks: {
      id: string;
      title: string;
      trackNo: number;
      durationSec: number;
      genre: string;
      pricePaise: number;
      previewKey: string | null;
      artist: { id: string; name: string };
    }[];
  },
  viewer?: {
    ownedTrackIds?: Set<string>;
    wishlistedTrackIds?: Set<string>;
    inWishlist?: boolean;
  },
): AlbumDetailDTO {
  const sortedTracks = [...album.tracks].sort((a, b) => a.trackNo - b.trackNo);
  const ownedTrackCount = viewer?.ownedTrackIds
    ? sortedTracks.filter((t) => viewer.ownedTrackIds!.has(t.id)).length
    : 0;
  return {
    ...toAlbumSummaryDTO(album, {
      ownedTrackCount,
      inWishlist: viewer?.inWishlist ?? false,
    }),
    tracks: sortedTracks.map((track) =>
      toTrackDTO(
        {
          ...track,
          album: { id: album.id, title: album.title, coverKey: album.coverKey },
        },
        {
          owned: viewer?.ownedTrackIds?.has(track.id) ?? false,
          inWishlist: viewer?.wishlistedTrackIds?.has(track.id) ?? false,
        },
      ),
    ),
  };
}

export function formatReceiptNumber(id: string, createdAt: Date): string {
  const yyyy = createdAt.getUTCFullYear();
  const mm = String(createdAt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(createdAt.getUTCDate()).padStart(2, '0');
  const suffix = id.replace(/-/g, '').slice(-6).toUpperCase();
  return `SS-${yyyy}${mm}${dd}-${suffix}`;
}

export function toOrderDTO(order: {
  id: string;
  status: 'PENDING' | 'PAID' | 'FAILED';
  totalPaise: number;
  currency: string;
  createdAt: Date;
  paidAt: Date | null;
  provider: string;
  items: {
    itemType: 'TRACK' | 'ALBUM';
    itemId: string;
    title: string;
    artistName: string;
    pricePaise: number;
  }[];
}): OrderDTO {
  return {
    id: order.id,
    receiptNumber: formatReceiptNumber(order.id, order.createdAt),
    status: order.status,
    totalPaise: order.totalPaise,
    currency: 'INR',
    createdAt: order.createdAt.toISOString(),
    paidAt: order.paidAt ? order.paidAt.toISOString() : null,
    provider: order.provider,
    items: order.items.map((item) => ({
      itemType: item.itemType,
      itemId: item.itemId,
      title: item.title,
      artistName: item.artistName,
      pricePaise: item.pricePaise,
    })),
  };
}
