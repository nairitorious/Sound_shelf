import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Trash2, Upload } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { Button } from '../../components/ui/Button';
import { PriceTag } from '../../components/ui/PriceTag';
import { ApiError, apiFetch } from '../../lib/api';
import { formatDuration } from '../../lib/format';
import type { TrackDTO } from '../../lib/types';
import { useToast } from '../../store/toast';

export function uploadWithProgress(
  uploadUrl: string,
  file: File,
  contentType: string,
  onProgress: (pct: number) => void,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', uploadUrl);
    xhr.setRequestHeader('Content-Type', contentType);
    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable) {
        onProgress(Math.round((ev.loaded / ev.total) * 100));
      }
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress(100);
        resolve();
      } else {
        reject(new Error(`Upload failed with status ${xhr.status}`));
      }
    };
    xhr.onerror = () => reject(new Error('Network error during upload'));
    xhr.send(file);
  });
}

export function AdminTracksSection({
  albumId,
  tracks,
}: {
  albumId: string;
  tracks: TrackDTO[];
}) {
  const qc = useQueryClient();
  const pushToast = useToast((s) => s.push);

  const [title, setTitle] = useState('');
  const [trackNo, setTrackNo] = useState(String(tracks.length + 1));
  const [priceRupees, setPriceRupees] = useState('19');
  const [masterFile, setMasterFile] = useState<File | null>(null);
  const [uploadPct, setUploadPct] = useState<number | null>(null);
  const [processingIds, setProcessingIds] = useState<Set<string>>(new Set());

  const refreshAlbum = () => {
    void qc.invalidateQueries({ queryKey: ['album', albumId] });
    void qc.invalidateQueries({ queryKey: ['admin', 'albums'] });
    void qc.invalidateQueries({ queryKey: ['albums'] });
    void qc.invalidateQueries({ queryKey: ['tracks'] });
  };

  const generatePreview = async (trackId: string) => {
    setProcessingIds((s) => new Set(s).add(trackId));
    try {
      await apiFetch<TrackDTO>(`/admin/tracks/${trackId}/generate-preview`, {
        method: 'POST',
      });
      pushToast('Preview generated', 'success');
      refreshAlbum();
    } catch (err) {
      pushToast(err instanceof ApiError ? err.message : 'Preview generation failed', 'error');
    } finally {
      setProcessingIds((s) => {
        const next = new Set(s);
        next.delete(trackId);
        return next;
      });
    }
  };

  const deleteTrackMutation = useMutation({
    mutationFn: (trackId: string) =>
      apiFetch<void>(`/admin/tracks/${trackId}`, { method: 'DELETE' }),
    onSuccess: () => {
      pushToast('Track deleted', 'info');
      refreshAlbum();
    },
    onError: (err) => {
      pushToast(err instanceof ApiError ? err.message : 'Could not delete track', 'error');
    },
  });

  const handleAddTrack = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !masterFile) {
      pushToast('Track title and master MP3 are required', 'error');
      return;
    }

    const numTrackNo = Number(trackNo);
    const pricePaise = Math.round(Number(priceRupees) * 100);
    if (!Number.isInteger(numTrackNo) || numTrackNo < 1) {
      pushToast('Track number must be at least 1', 'error');
      return;
    }
    if (!Number.isFinite(pricePaise) || pricePaise < 100) {
      pushToast('Price must be at least ₹1', 'error');
      return;
    }

    try {
      const entityId = crypto.randomUUID();
      setUploadPct(0);
      const signed = await apiFetch<{ uploadUrl: string; key: string }>(
        '/admin/uploads/sign',
        {
          method: 'POST',
          body: JSON.stringify({
            kind: 'master',
            contentType: 'audio/mpeg',
            entityId,
          }),
        },
      );

      await uploadWithProgress(signed.uploadUrl, masterFile, 'audio/mpeg', setUploadPct);

      const created = await apiFetch<TrackDTO>('/admin/tracks', {
        method: 'POST',
        body: JSON.stringify({
          albumId,
          title: title.trim(),
          trackNo: numTrackNo,
          pricePaise,
          masterKey: signed.key,
        }),
      });

      setTitle('');
      setTrackNo(String(numTrackNo + 1));
      setMasterFile(null);
      setUploadPct(null);
      refreshAlbum();

      await generatePreview(created.id);
    } catch (err) {
      setUploadPct(null);
      pushToast(err instanceof ApiError ? err.message : 'Failed to add track', 'error');
    }
  };

  return (
    <section className="space-y-4 rounded-card border border-border bg-surface p-6">
      <h2 className="text-lg font-bold">Tracks ({tracks.length})</h2>

      {tracks.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-border text-xs text-muted">
              <tr>
                <th className="py-2 pr-3 font-medium">#</th>
                <th className="py-2 pr-3 font-medium">Title</th>
                <th className="py-2 pr-3 font-medium">Duration</th>
                <th className="py-2 pr-3 font-medium">Price</th>
                <th className="py-2 pr-3 font-medium">Preview status</th>
                <th className="py-2 text-right font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {tracks.map((track) => {
                const isProcessing = processingIds.has(track.id);
                return (
                  <tr key={track.id}>
                    <td className="py-2.5 pr-3 text-muted">{track.trackNo}</td>
                    <td className="py-2.5 pr-3 font-medium">{track.title}</td>
                    <td className="py-2.5 pr-3 text-muted">
                      {formatDuration(track.durationSec)}
                    </td>
                    <td className="py-2.5 pr-3 font-semibold">
                      <PriceTag paise={track.pricePaise} />
                    </td>
                    <td className="py-2.5 pr-3">
                      {isProcessing ? (
                        <span className="rounded-full bg-accent/15 px-2.5 py-0.5 text-xs font-medium text-accent">
                          Processing
                        </span>
                      ) : track.previewUrl ? (
                        <span className="rounded-full bg-success/15 px-2.5 py-0.5 text-xs font-medium text-success">
                          Preview ready
                        </span>
                      ) : (
                        <span className="rounded-full bg-border px-2.5 py-0.5 text-xs font-medium text-muted">
                          Missing master
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 text-right">
                      <div className="inline-flex items-center gap-2">
                        <Button
                          size="sm"
                          variant="secondary"
                          disabled={isProcessing}
                          onClick={() => void generatePreview(track.id)}
                        >
                          Generate preview
                        </Button>
                        <button
                          type="button"
                          onClick={() => deleteTrackMutation.mutate(track.id)}
                          aria-label={`Delete ${track.title}`}
                          className="rounded-btn border border-border bg-bg p-1.5 text-muted hover:text-danger"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <form onSubmit={handleAddTrack} className="space-y-3 border-t border-border pt-4">
        <h3 className="text-sm font-semibold">Add track</h3>
        <div className="grid gap-3 sm:grid-cols-4">
          <div className="sm:col-span-2">
            <label htmlFor="track-title" className="block text-xs font-medium text-muted">
              Track title
            </label>
            <input
              id="track-title"
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="mt-1 w-full rounded-btn border border-border bg-bg px-3 py-2 text-sm text-text focus:border-accent focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="track-no" className="block text-xs font-medium text-muted">
              Track #
            </label>
            <input
              id="track-no"
              type="number"
              min={1}
              required
              value={trackNo}
              onChange={(e) => setTrackNo(e.target.value)}
              className="mt-1 w-full rounded-btn border border-border bg-bg px-3 py-2 text-sm text-text focus:border-accent focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="track-price" className="block text-xs font-medium text-muted">
              Price (₹)
            </label>
            <input
              id="track-price"
              type="number"
              min={1}
              required
              value={priceRupees}
              onChange={(e) => setPriceRupees(e.target.value)}
              className="mt-1 w-full rounded-btn border border-border bg-bg px-3 py-2 text-sm text-text focus:border-accent focus:outline-none"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-btn border border-border bg-bg px-3 py-2 text-sm hover:border-accent/60">
            <Upload className="h-4 w-4 text-muted" aria-hidden="true" />
            <span>{masterFile ? masterFile.name : 'Choose master MP3'}</span>
            <input
              type="file"
              accept="audio/mpeg,.mp3"
              className="sr-only"
              onChange={(e) => setMasterFile(e.target.files?.[0] ?? null)}
            />
          </label>
          <Button type="submit" loading={uploadPct !== null}>
            Upload &amp; add track
          </Button>
          {uploadPct !== null && (
            <span className="text-xs text-muted">Uploading: {uploadPct}%</span>
          )}
        </div>
      </form>
    </section>
  );
}
