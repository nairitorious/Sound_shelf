import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Upload } from 'lucide-react';
import { type FormEvent, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { AdminTracksSection, uploadWithProgress } from '../../components/admin/AdminTracksSection';
import { ErrorState } from '../../components/states/ErrorState';
import { Skeleton } from '../../components/states/Skeleton';
import { Button } from '../../components/ui/Button';
import { ApiError, apiFetch } from '../../lib/api';
import type { AlbumDetailDTO, ArtistDTO } from '../../lib/types';
import { useToast } from '../../store/toast';
import { AdminNav } from './AdminAlbumsPage';

export function AdminAlbumFormPage() {
  const { id } = useParams<{ id: string }>();
  const isEditing = Boolean(id);
  const navigate = useNavigate();
  const qc = useQueryClient();
  const pushToast = useToast((s) => s.push);

  const artistsQuery = useQuery({
    queryKey: ['admin', 'artists'],
    queryFn: () => apiFetch<{ items: ArtistDTO[] }>('/admin/artists'),
  });

  const albumQuery = useQuery({
    queryKey: ['album', id],
    enabled: isEditing,
    queryFn: () => apiFetch<AlbumDetailDTO>(`/albums/${id}`),
  });

  const [artistId, setArtistId] = useState('');
  const [title, setTitle] = useState('');
  const [genre, setGenre] = useState('Electronic');
  const [releaseDate, setReleaseDate] = useState('2026-01-15');
  const [priceRupees, setPriceRupees] = useState('199');
  const [featured, setFeatured] = useState(false);
  const [coverKey, setCoverKey] = useState('');
  const [coverPreviewUrl, setCoverPreviewUrl] = useState('');
  const [coverUploading, setCoverUploading] = useState(false);

  const [showNewArtist, setShowNewArtist] = useState(false);
  const [newArtistName, setNewArtistName] = useState('');
  const [newArtistBio, setNewArtistBio] = useState('');

  useEffect(() => {
    const album = albumQuery.data;
    if (!album) return;
    setArtistId(album.artist.id);
    setTitle(album.title);
    setGenre(album.genre);
    setReleaseDate(album.releaseDate.slice(0, 10));
    setPriceRupees(String(Math.round(album.pricePaise / 100)));
    setFeatured(album.featured);
    setCoverPreviewUrl(album.coverUrl);
    const idx = album.coverUrl.indexOf('/covers/');
    if (idx !== -1) {
      setCoverKey(album.coverUrl.slice(idx + 1));
    }
  }, [albumQuery.data]);

  const createArtistMutation = useMutation({
    mutationFn: () =>
      apiFetch<{ artist: ArtistDTO }>('/admin/artists', {
        method: 'POST',
        body: JSON.stringify({ name: newArtistName.trim(), bio: newArtistBio.trim() }),
      }),
    onSuccess: (data) => {
      void qc.invalidateQueries({ queryKey: ['admin', 'artists'] });
      setArtistId(data.artist.id);
      setNewArtistName('');
      setNewArtistBio('');
      setShowNewArtist(false);
      pushToast(`Artist “${data.artist.name}” created`, 'success');
    },
    onError: (err) => {
      pushToast(err instanceof ApiError ? err.message : 'Failed to create artist', 'error');
    },
  });

  const handleCoverSelect = async (file: File | undefined) => {
    if (!file) return;
    const contentType = file.type || 'image/svg+xml';
    setCoverUploading(true);
    try {
      const signed = await apiFetch<{ uploadUrl: string; key: string }>(
        '/admin/uploads/sign',
        {
          method: 'POST',
          body: JSON.stringify({
            kind: 'cover',
            contentType,
            entityId: id ?? crypto.randomUUID(),
          }),
        },
      );
      await uploadWithProgress(signed.uploadUrl, file, contentType, () => {});
      setCoverKey(signed.key);
      setCoverPreviewUrl(URL.createObjectURL(file));
      pushToast('Cover uploaded', 'success');
    } catch (err) {
      pushToast(err instanceof ApiError ? err.message : 'Cover upload failed', 'error');
    } finally {
      setCoverUploading(false);
    }
  };

  const saveAlbumMutation = useMutation({
    mutationFn: async () => {
      const pricePaise = Math.round(Number(priceRupees) * 100);
      if (!artistId) throw new Error('Please select an artist');
      if (!title.trim()) throw new Error('Title is required');
      if (!coverKey) throw new Error('Please upload a cover image');
      if (!Number.isFinite(pricePaise) || pricePaise < 100) {
        throw new Error('Price must be at least ₹1');
      }

      const payload = {
        artistId,
        title: title.trim(),
        genre: genre.trim(),
        releaseDate,
        pricePaise,
        coverKey,
        featured,
      };

      if (isEditing) {
        return apiFetch<AlbumDetailDTO>(`/admin/albums/${id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
      }
      return apiFetch<AlbumDetailDTO>('/admin/albums', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },
    onSuccess: (saved) => {
      void qc.invalidateQueries({ queryKey: ['admin', 'albums'] });
      void qc.invalidateQueries({ queryKey: ['albums'] });
      void qc.invalidateQueries({ queryKey: ['genres'] });
      void qc.invalidateQueries({ queryKey: ['album', saved.id] });
      pushToast(isEditing ? 'Album updated' : 'Album created — now add tracks', 'success');
      if (!isEditing) {
        navigate(`/admin/albums/${saved.id}`, { replace: true });
      }
    },
    onError: (err) => {
      pushToast(err instanceof Error ? err.message : 'Could not save album', 'error');
    },
  });

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    saveAlbumMutation.mutate();
  };

  if (isEditing && albumQuery.isLoading) {
    return (
      <div className="space-y-4">
        <AdminNav active="albums" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (isEditing && albumQuery.isError) {
    return (
      <div className="space-y-4">
        <AdminNav active="albums" />
        <ErrorState message="Could not load album." onRetry={() => void albumQuery.refetch()} />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <AdminNav active={isEditing ? 'albums' : 'new'} />

      <h1 className="text-2xl font-bold tracking-tight">
        {isEditing ? `Edit Album: ${albumQuery.data?.title ?? ''}` : 'New Album'}
      </h1>

      <form
        onSubmit={handleSubmit}
        className="space-y-5 rounded-card border border-border bg-surface p-6"
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <div className="flex items-center justify-between">
              <label htmlFor="album-artist" className="block text-xs font-medium text-muted">
                Artist
              </label>
              <button
                type="button"
                onClick={() => setShowNewArtist((v) => !v)}
                className="inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Add artist
              </button>
            </div>
            <select
              id="album-artist"
              value={artistId}
              onChange={(e) => setArtistId(e.target.value)}
              required
              className="mt-1 w-full rounded-btn border border-border bg-bg px-3 py-2 text-sm text-text focus:border-accent focus:outline-none"
            >
              <option value="">Select artist...</option>
              {(artistsQuery.data?.items ?? []).map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="album-title" className="block text-xs font-medium text-muted">
              Album title
            </label>
            <input
              id="album-title"
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="mt-1 w-full rounded-btn border border-border bg-bg px-3 py-2 text-sm text-text focus:border-accent focus:outline-none"
            />
          </div>
        </div>

        {showNewArtist && (
          <div className="space-y-3 rounded-card border border-accent/40 bg-bg p-4">
            <p className="text-xs font-semibold text-accent">Create new artist</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <input
                type="text"
                value={newArtistName}
                onChange={(e) => setNewArtistName(e.target.value)}
                placeholder="Artist name"
                aria-label="New artist name"
                className="rounded-btn border border-border bg-surface px-3 py-2 text-sm text-text focus:border-accent focus:outline-none"
              />
              <input
                type="text"
                value={newArtistBio}
                onChange={(e) => setNewArtistBio(e.target.value)}
                placeholder="Short bio"
                aria-label="New artist bio"
                className="rounded-btn border border-border bg-surface px-3 py-2 text-sm text-text focus:border-accent focus:outline-none"
              />
            </div>
            <div className="flex gap-2">
              <Button
                size="sm"
                loading={createArtistMutation.isPending}
                onClick={() => createArtistMutation.mutate()}
              >
                Save artist
              </Button>
              <Button size="sm" variant="secondary" onClick={() => setShowNewArtist(false)}>
                Cancel
              </Button>
            </div>
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label htmlFor="album-genre" className="block text-xs font-medium text-muted">
              Genre
            </label>
            <input
              id="album-genre"
              type="text"
              required
              value={genre}
              onChange={(e) => setGenre(e.target.value)}
              className="mt-1 w-full rounded-btn border border-border bg-bg px-3 py-2 text-sm text-text focus:border-accent focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="album-date" className="block text-xs font-medium text-muted">
              Release date
            </label>
            <input
              id="album-date"
              type="date"
              required
              value={releaseDate}
              onChange={(e) => setReleaseDate(e.target.value)}
              className="mt-1 w-full rounded-btn border border-border bg-bg px-3 py-2 text-sm text-text focus:border-accent focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="album-price" className="block text-xs font-medium text-muted">
              Price (₹)
            </label>
            <input
              id="album-price"
              type="number"
              min={1}
              required
              value={priceRupees}
              onChange={(e) => setPriceRupees(e.target.value)}
              className="mt-1 w-full rounded-btn border border-border bg-bg px-3 py-2 text-sm text-text focus:border-accent focus:outline-none"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-6">
          <div className="flex items-center gap-4">
            {coverPreviewUrl && (
              <img
                src={coverPreviewUrl}
                alt="Album cover preview"
                className="h-20 w-20 rounded-card border border-border object-cover"
              />
            )}
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-btn border border-border bg-bg px-3 py-2 text-sm hover:border-accent/60">
              <Upload className="h-4 w-4 text-muted" aria-hidden="true" />
              <span>{coverUploading ? 'Uploading cover...' : 'Upload cover image'}</span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,image/svg+xml"
                className="sr-only"
                onChange={(e) => void handleCoverSelect(e.target.files?.[0])}
              />
            </label>
          </div>

          <label className="inline-flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={featured}
              onChange={(e) => setFeatured(e.target.checked)}
              className="h-4 w-4 accent-accent"
            />
            Featured on Home
          </label>
        </div>

        <Button type="submit" loading={saveAlbumMutation.isPending}>
          {isEditing ? 'Save changes' : 'Create album'}
        </Button>
      </form>

      {isEditing && albumQuery.data && (
        <AdminTracksSection albumId={albumQuery.data.id} tracks={albumQuery.data.tracks} />
      )}
    </div>
  );
}
