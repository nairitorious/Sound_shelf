export interface Paged<T> {
  items: T[];
  page: number;
  limit: number;
  total: number;
}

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

export interface SearchResponseDTO {
  tracks: TrackDTO[];
  albums: AlbumSummaryDTO[];
  artists: ArtistDTO[];
}
