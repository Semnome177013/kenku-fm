import { useSyncExternalStore } from "react";
import { Track } from "../playlists/playlistsSlice";

/**
 * Modo fone: a faixa que está tocando só no fone do mestre (lado direito),
 * enquanto a música atual continua no Discord (e no lado esquerdo do fone).
 */
export type Preview = {
  track: Track;
  playlistId: string;
  tracks: string[];
  /** posição (s) no momento `startedAt` */
  offset: number;
  startedAt: number;
  /** duração em segundos (0 até ler o arquivo) */
  duration: number;
  /** volume só da prévia, no fone (0 a 1) */
  volume: number;
};

const VOLUME_KEY = "kenku-modo-fone-volume";
function savedVolume() {
  try {
    const v = Number(localStorage.getItem(VOLUME_KEY));
    return Number.isFinite(v) && localStorage.getItem(VOLUME_KEY) !== null ? v : 0.6;
  } catch {
    return 0.6;
  }
}

let state: Preview | null = null;
let volume = savedVolume();
const listeners = new Set<() => void>();

function set(next: Preview | null) {
  state = next;
  for (const listener of listeners) {
    listener();
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getPreview() {
  return state;
}

/** Posição atual da prévia em segundos (para no fim da música) */
export function previewPosition(preview: Preview | null = state) {
  if (!preview) {
    return 0;
  }
  const position = preview.offset + (performance.now() - preview.startedAt) / 1000;
  return preview.duration ? Math.min(position, preview.duration) : position;
}

export function startPreview(
  track: Track,
  playlistId: string,
  tracks: string[],
  onError?: (message: string) => void
) {
  set({ track, playlistId, tracks, offset: 0, startedAt: performance.now(), duration: 0, volume });
  // lê só a duração do arquivo, para a barra de posição
  const audio = new Audio();
  audio.preload = "metadata";
  audio.onloadedmetadata = () => {
    if (state?.track.id === track.id && Number.isFinite(audio.duration)) {
      set({ ...state, duration: audio.duration });
    }
    audio.src = "";
  };
  audio.src = track.url;
  window.player.previewPlay(track.url, 0, volume).catch(() => {
    stopPreview();
    onError?.(`Não foi possível ouvir a prévia de: ${track.title}`);
  });
}

/** Adianta/volta a prévia */
export function seekPreview(position: number) {
  if (!state) {
    return;
  }
  const to = Math.max(0, state.duration ? Math.min(position, state.duration - 0.5) : position);
  set({ ...state, offset: to, startedAt: performance.now() });
  window.player.previewSeek(to);
}

/** Volume só da prévia, no fone; o Discord não muda */
export function setPreviewVolume(value: number) {
  volume = Math.max(0, Math.min(1, value));
  try {
    localStorage.setItem(VOLUME_KEY, String(volume));
  } catch {
    // sem localStorage: só não lembra o volume
  }
  if (state) {
    set({ ...state, volume });
  }
  window.player.previewVolume(volume);
}

export function stopPreview() {
  if (!state) {
    return;
  }
  set(null);
  window.player.previewStop();
}

export function usePreview() {
  return useSyncExternalStore(subscribe, getPreview);
}
