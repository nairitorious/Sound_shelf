import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useLocation, useNavigate } from 'react-router-dom';
import { ApiError, apiFetch } from '../lib/api';
import type {
  AlbumDetailDTO,
  AlbumSummaryDTO,
  ArtistDetailDTO,
  Paged,
  SearchResponseDTO,
  TrackDTO,
  WishlistResponseDTO,
} from '../lib/types';
import { useToast } from '../store/toast';
import { useMe } from './useAuth';

interface ToggleVars {
  itemType: 'TRACK' | 'ALBUM';
  itemId: string;
  inWishlist: boolean;
}

function patchTrack(track: TrackDTO, itemId: string, nextVal: boolean): TrackDTO {
  return track.id === itemId ? { ...track, inWishlist: nextVal } : track;
}

function patchAlbum(album: AlbumSummaryDTO, itemId: string, nextVal: boolean): AlbumSummaryDTO {
  return album.id === itemId ? { ...album, inWishlist: nextVal } : album;
}

export function useWishlist() {
  const { data: user } = useMe();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const location = useLocation();
  const pushToast = useToast((s) => s.push);

  const mutation = useMutation({
    mutationFn: async ({ itemType, itemId, inWishlist }: ToggleVars) => {
      if (inWishlist) {
        await apiFetch<void>(`/wishlist/${itemType}/${itemId}`, { method: 'DELETE' });
      } else {
        await apiFetch<void>('/wishlist', {
          method: 'POST',
          body: JSON.stringify({ itemType, itemId }),
        });
      }
    },
    onMutate: async ({ itemType, itemId, inWishlist }) => {
      const nextVal = !inWishlist;

      await Promise.all([
        qc.cancelQueries({ queryKey: ['albums'] }),
        qc.cancelQueries({ queryKey: ['album'] }),
        qc.cancelQueries({ queryKey: ['tracks'] }),
        qc.cancelQueries({ queryKey: ['track'] }),
        qc.cancelQueries({ queryKey: ['search'] }),
        qc.cancelQueries({ queryKey: ['artist'] }),
        qc.cancelQueries({ queryKey: ['wishlist'] }),
      ]);

      const snapshots = [
        ...qc.getQueriesData({ queryKey: ['albums'] }),
        ...qc.getQueriesData({ queryKey: ['album'] }),
        ...qc.getQueriesData({ queryKey: ['tracks'] }),
        ...qc.getQueriesData({ queryKey: ['track'] }),
        ...qc.getQueriesData({ queryKey: ['search'] }),
        ...qc.getQueriesData({ queryKey: ['artist'] }),
        ...qc.getQueriesData({ queryKey: ['wishlist'] }),
      ];

      if (itemType === 'ALBUM') {
        qc.setQueriesData<Paged<AlbumSummaryDTO>>({ queryKey: ['albums'] }, (old) =>
          old ? { ...old, items: old.items.map((a) => patchAlbum(a, itemId, nextVal)) } : old,
        );
        qc.setQueriesData<AlbumDetailDTO>({ queryKey: ['album'] }, (old) =>
          old && old.id === itemId ? { ...old, inWishlist: nextVal } : old,
        );
      } else {
        qc.setQueriesData<Paged<TrackDTO>>({ queryKey: ['tracks'] }, (old) =>
          old ? { ...old, items: old.items.map((t) => patchTrack(t, itemId, nextVal)) } : old,
        );
        qc.setQueriesData<TrackDTO>({ queryKey: ['track'] }, (old) =>
          old && old.id === itemId ? { ...old, inWishlist: nextVal } : old,
        );
        qc.setQueriesData<AlbumDetailDTO>({ queryKey: ['album'] }, (old) =>
          old ? { ...old, tracks: old.tracks.map((t) => patchTrack(t, itemId, nextVal)) } : old,
        );
      }

      qc.setQueriesData<SearchResponseDTO>({ queryKey: ['search'] }, (old) =>
        old
          ? {
              ...old,
              tracks:
                itemType === 'TRACK'
                  ? old.tracks.map((t) => patchTrack(t, itemId, nextVal))
                  : old.tracks,
              albums:
                itemType === 'ALBUM'
                  ? old.albums.map((a) => patchAlbum(a, itemId, nextVal))
                  : old.albums,
            }
          : old,
      );

      qc.setQueriesData<ArtistDetailDTO>({ queryKey: ['artist'] }, (old) =>
        old
          ? {
              ...old,
              albums:
                itemType === 'ALBUM'
                  ? old.albums.map((a) => patchAlbum(a, itemId, nextVal))
                  : old.albums,
              popularTracks:
                itemType === 'TRACK'
                  ? old.popularTracks.map((t) => patchTrack(t, itemId, nextVal))
                  : old.popularTracks,
            }
          : old,
      );

      if (!nextVal) {
        qc.setQueriesData<WishlistResponseDTO>({ queryKey: ['wishlist'] }, (old) =>
          old
            ? {
                tracks:
                  itemType === 'TRACK'
                    ? old.tracks.filter((t) => t.id !== itemId)
                    : old.tracks,
                albums:
                  itemType === 'ALBUM'
                    ? old.albums.filter((a) => a.id !== itemId)
                    : old.albums,
              }
            : old,
        );
      }

      return { snapshots };
    },
    onError: (err, _vars, ctx) => {
      if (ctx?.snapshots) {
        for (const [key, data] of ctx.snapshots) {
          qc.setQueryData(key, data);
        }
      }
      pushToast(err instanceof ApiError ? err.message : 'Wishlist update failed', 'error');
    },
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: ['wishlist'] });
      void qc.invalidateQueries({ queryKey: ['albums'] });
      void qc.invalidateQueries({ queryKey: ['album'] });
      void qc.invalidateQueries({ queryKey: ['tracks'] });
      void qc.invalidateQueries({ queryKey: ['track'] });
      void qc.invalidateQueries({ queryKey: ['search'] });
      void qc.invalidateQueries({ queryKey: ['artist'] });
    },
  });

  const toggle = (itemType: 'TRACK' | 'ALBUM', itemId: string, inWishlist: boolean) => {
    if (!user) {
      const next = encodeURIComponent(`${location.pathname}${location.search}`);
      navigate(`/login?next=${next}`);
      return;
    }
    mutation.mutate({ itemType, itemId, inWishlist });
  };

  return { toggle, isPending: mutation.isPending };
}
