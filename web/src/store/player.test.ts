import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { TrackDTO } from '../lib/types';
import { resetPlayerForTest, usePlayer } from './player';

type Listener = () => void;

class StubAudio {
  public src = '';
  public volume = 1;
  public currentTime = 0;
  public duration = 30;
  public paused = true;
  private listeners = new Map<string, Listener[]>();

  play = vi.fn(() => {
    this.paused = false;
    return Promise.resolve();
  });

  pause = vi.fn(() => {
    this.paused = true;
  });

  load = vi.fn();

  removeAttribute = vi.fn((attr: string) => {
    if (attr === 'src') this.src = '';
  });

  addEventListener = vi.fn((event: string, cb: Listener) => {
    const list = this.listeners.get(event) ?? [];
    list.push(cb);
    this.listeners.set(event, list);
  });

  emit(event: string) {
    for (const cb of this.listeners.get(event) ?? []) {
      cb();
    }
  }
}

function makeTrack(id: string, previewUrl: string | null = `http://localhost:9000/music-public/previews/${id}.mp3`): TrackDTO {
  return {
    id,
    title: `Track ${id}`,
    trackNo: 1,
    durationSec: 40,
    genre: 'Rock',
    pricePaise: 1500,
    previewUrl,
    album: {
      id: 'album-1',
      title: 'Album 1',
      coverUrl: 'http://localhost:9000/music-public/covers/album-1.svg',
    },
    artist: {
      id: 'artist-1',
      name: 'Neon Harbor',
    },
    owned: false,
    inWishlist: false,
  };
}

describe('usePlayer store', () => {
  let lastAudio: StubAudio;

  beforeEach(() => {
    window.localStorage.clear();
    lastAudio = new StubAudio();
    vi.stubGlobal(
      'Audio',
      vi.fn(() => {
        lastAudio = new StubAudio();
        return lastAudio;
      }),
    );
    resetPlayerForTest();
  });

  it('sets queue and index on play and starts playback', () => {
    const t1 = makeTrack('t1');
    const t2 = makeTrack('t2');
    usePlayer.getState().play(t2, [t1, t2]);

    const state = usePlayer.getState();
    expect(state.queue).toHaveLength(2);
    expect(state.index).toBe(1);
    expect(state.isPlaying).toBe(true);
    expect(lastAudio.src).toBe(t2.previewUrl);
    expect(lastAudio.play).toHaveBeenCalledTimes(1);
  });

  it('stops at the end of the queue on next', () => {
    const t1 = makeTrack('t1');
    const t2 = makeTrack('t2');
    usePlayer.getState().play(t1, [t1, t2]);
    expect(usePlayer.getState().index).toBe(0);

    usePlayer.getState().next();
    expect(usePlayer.getState().index).toBe(1);
    expect(usePlayer.getState().isPlaying).toBe(true);

    usePlayer.getState().next();
    expect(usePlayer.getState().isPlaying).toBe(false);
    expect(usePlayer.getState().currentTime).toBe(0);
  });

  it('clamps prev at index 0 and steps back when index > 0', () => {
    const t1 = makeTrack('t1');
    const t2 = makeTrack('t2');
    usePlayer.getState().play(t1, [t1, t2]);

    usePlayer.getState().prev();
    expect(usePlayer.getState().index).toBe(0);

    usePlayer.getState().next();
    expect(usePlayer.getState().index).toBe(1);

    usePlayer.getState().prev();
    expect(usePlayer.getState().index).toBe(0);
  });

  it('persists volume in localStorage', () => {
    usePlayer.getState().setVolume(0.35);
    expect(usePlayer.getState().volume).toBe(0.35);
    expect(window.localStorage.getItem('soundshelf-volume')).toBe('0.35');
  });

  it('skips tracks with null previewUrl', () => {
    const t1 = makeTrack('t1', null);
    const t2 = makeTrack('t2');
    usePlayer.getState().play(t1, [t1, t2]);

    const state = usePlayer.getState();
    expect(state.index).toBe(1);
    expect(state.isPlaying).toBe(true);
    expect(lastAudio.src).toBe(t2.previewUrl);
  });
});
