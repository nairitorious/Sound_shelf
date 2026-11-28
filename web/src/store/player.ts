import { create } from 'zustand';
import type { TrackDTO } from '../lib/types';
import { useToast } from './toast';

const VOLUME_STORAGE_KEY = 'soundshelf-volume';

function readStoredVolume(): number {
  if (typeof window === 'undefined') return 0.8;
  try {
    const raw = window.localStorage.getItem(VOLUME_STORAGE_KEY);
    if (raw !== null) {
      const parsed = Number(raw);
      if (Number.isFinite(parsed)) {
        return Math.min(1, Math.max(0, parsed));
      }
    }
  } catch {
    // ignore storage errors
  }
  return 0.8;
}

function writeStoredVolume(volume: number): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(VOLUME_STORAGE_KEY, String(volume));
  } catch {
    // ignore storage errors
  }
}

let sharedAudio: HTMLAudioElement | null = null;

function getAudio(): HTMLAudioElement | null {
  if (sharedAudio) return sharedAudio;
  if (typeof Audio === 'undefined') return null;

  const audio = new Audio();
  audio.volume = usePlayer.getState().volume;

  audio.addEventListener('timeupdate', () => {
    usePlayer.setState({ currentTime: audio.currentTime });
  });

  audio.addEventListener('loadedmetadata', () => {
    if (Number.isFinite(audio.duration) && audio.duration > 0) {
      usePlayer.setState({ duration: audio.duration });
    }
  });

  audio.addEventListener('ended', () => {
    usePlayer.getState().next();
  });

  audio.addEventListener('error', () => {
    usePlayer.setState({ isPlaying: false });
    useToast.getState().push('Could not load preview', 'error');
  });

  sharedAudio = audio;
  return sharedAudio;
}

export function resetPlayerForTest(): void {
  if (sharedAudio) {
    sharedAudio.pause();
  }
  sharedAudio = null;
  usePlayer.setState({
    queue: [],
    index: -1,
    isPlaying: false,
    currentTime: 0,
    duration: 0,
    volume: readStoredVolume(),
  });
}

interface PlayerState {
  queue: TrackDTO[];
  index: number;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  play: (track: TrackDTO, queue?: TrackDTO[]) => void;
  toggle: () => void;
  next: () => void;
  prev: () => void;
  seek: (seconds: number) => void;
  setVolume: (v: number) => void;
  close: () => void;
}

function findNextPlayableIndex(queue: TrackDTO[], startIndex: number): number {
  for (let i = startIndex; i < queue.length; i++) {
    if (queue[i].previewUrl) {
      return i;
    }
    useToast.getState().push('Preview not available', 'info');
  }
  return -1;
}

function startTrackAt(queue: TrackDTO[], targetIndex: number): void {
  const playableIndex = findNextPlayableIndex(queue, targetIndex);
  if (playableIndex === -1) {
    const audio = getAudio();
    if (audio) {
      audio.pause();
      audio.currentTime = 0;
    }
    usePlayer.setState({
      queue,
      index: -1,
      isPlaying: false,
      currentTime: 0,
      duration: 0,
    });
    return;
  }

  const track = queue[playableIndex];
  const audio = getAudio();
  const volume = usePlayer.getState().volume;

  usePlayer.setState({
    queue,
    index: playableIndex,
    isPlaying: true,
    currentTime: 0,
    duration: Math.min(30, track.durationSec || 30),
  });

  if (audio && track.previewUrl) {
    audio.volume = volume;
    audio.src = track.previewUrl;
    audio.currentTime = 0;
    const playPromise = audio.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(() => {
        usePlayer.setState({ isPlaying: false });
        useToast.getState().push('Press play to start', 'info');
      });
    }
  }
}

export const usePlayer = create<PlayerState>((set, get) => ({
  queue: [],
  index: -1,
  isPlaying: false,
  currentTime: 0,
  duration: 0,
  volume: readStoredVolume(),

  play: (track, queue) => {
    const nextQueue = queue && queue.length > 0 ? queue : [track];
    const foundIdx = nextQueue.findIndex((t) => t.id === track.id);
    if (foundIdx === -1) {
      startTrackAt([track, ...nextQueue], 0);
      return;
    }
    startTrackAt(nextQueue, foundIdx);
  },

  toggle: () => {
    const { queue, index, isPlaying, volume } = get();
    if (index < 0 || index >= queue.length) return;
    const track = queue[index];
    if (!track.previewUrl) return;

    const audio = getAudio();
    if (isPlaying) {
      audio?.pause();
      set({ isPlaying: false });
      return;
    }

    set({ isPlaying: true });
    if (audio) {
      audio.volume = volume;
      if (!audio.src) {
        audio.src = track.previewUrl;
      }
      const playPromise = audio.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => {
          set({ isPlaying: false });
          useToast.getState().push('Press play to start', 'info');
        });
      }
    }
  },

  next: () => {
    const { queue, index } = get();
    if (queue.length === 0 || index < 0) return;
    const nextIdx = findNextPlayableIndex(queue, index + 1);
    if (nextIdx === -1) {
      const audio = getAudio();
      if (audio) {
        audio.pause();
        audio.currentTime = 0;
      }
      set({ isPlaying: false, currentTime: 0 });
      return;
    }
    startTrackAt(queue, nextIdx);
  },

  prev: () => {
    const { queue, index, currentTime } = get();
    if (queue.length === 0 || index < 0) return;

    if (currentTime > 3 || index === 0) {
      const audio = getAudio();
      if (audio) {
        audio.currentTime = 0;
      }
      set({ currentTime: 0 });
      return;
    }

    for (let i = index - 1; i >= 0; i--) {
      if (queue[i].previewUrl) {
        startTrackAt(queue, i);
        return;
      }
    }

    const audio = getAudio();
    if (audio) {
      audio.currentTime = 0;
    }
    set({ currentTime: 0 });
  },

  seek: (seconds) => {
    const { duration } = get();
    const max = duration > 0 ? duration : 30;
    const clamped = Math.min(max, Math.max(0, seconds));
    const audio = getAudio();
    if (audio) {
      audio.currentTime = clamped;
    }
    set({ currentTime: clamped });
  },

  setVolume: (v) => {
    const clamped = Math.min(1, Math.max(0, v));
    writeStoredVolume(clamped);
    const audio = getAudio();
    if (audio) {
      audio.volume = clamped;
    }
    set({ volume: clamped });
  },

  close: () => {
    const audio = getAudio();
    if (audio) {
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
    }
    set({
      queue: [],
      index: -1,
      isPlaying: false,
      currentTime: 0,
      duration: 0,
    });
  },
}));
