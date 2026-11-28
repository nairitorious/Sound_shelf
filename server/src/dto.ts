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
}

export interface AlbumDetailDTO extends AlbumSummaryDTO {
  tracks: TrackDTO[];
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

export function toAlbumSummaryDTO(album: {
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
}): AlbumSummaryDTO {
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
  };
}

export function toTrackDTO(track: {
  id: string;
  title: string;
  trackNo: number;
  durationSec: number;
  genre: string;
  pricePaise: number;
  previewKey: string | null;
  album: { id: string; title: string; coverKey: string };
  artist: { id: string; name: string };
}): TrackDTO {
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
  };
}

export function toAlbumDetailDTO(album: {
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
}): AlbumDetailDTO {
  const sortedTracks = [...album.tracks].sort((a, b) => a.trackNo - b.trackNo);
  return {
    ...toAlbumSummaryDTO(album),
    tracks: sortedTracks.map((track) =>
      toTrackDTO({
        ...track,
        album: { id: album.id, title: album.title, coverKey: album.coverKey },
      }),
    ),
  };
}
