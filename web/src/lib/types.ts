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

export interface PaymentChallengeDTO {
  provider: 'mock' | 'razorpay';
  providerOrderId: string;
  amountPaise: number;
  currency: 'INR';
  keyId?: string;
}

export interface CreateOrderResponseDTO {
  order: OrderDTO;
  payment: PaymentChallengeDTO;
}

export interface LibraryItemDTO {
  track: TrackDTO;
  purchasedAt: string;
  downloadsUsed: number;
  downloadsRemaining: number;
}

export interface DownloadResponseDTO {
  url: string;
  expiresInSeconds: number;
  downloadsRemaining: number;
}

export interface WishlistResponseDTO {
  tracks: TrackDTO[];
  albums: AlbumSummaryDTO[];
}

export interface ArtistDetailDTO {
  artist: ArtistDTO;
  albums: AlbumSummaryDTO[];
  popularTracks: TrackDTO[];
}

export interface AdminStatsDTO {
  revenuePaise: number;
  orderCount: number;
  unitsSold: number;
  topItems: {
    itemType: 'TRACK' | 'ALBUM';
    itemId: string;
    title: string;
    artistName: string;
    units: number;
    revenuePaise: number;
  }[];
  daily: {
    date: string;
    revenuePaise: number;
    orders: number;
  }[];
}
