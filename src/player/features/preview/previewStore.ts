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
  offset: number;
  startedAt: number;
};

let state: Preview | null = null;
const listeners = new Set<() => void>();

function emit() {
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

/** Posição atual da prévia em segundos */
export function previewPosition(preview: Preview | null = state) {
  return preview
    ? preview.offset + (performance.now() - preview.startedAt) / 1000
    : 0;
}

export function startPreview(
  track: Track,
  playlistId: string,
  tracks: string[],
  onError?: (message: string) => void
) {
  state = { track, playlistId, tracks, offset: 0, startedAt: performance.now() };
  emit();
  window.player.previewPlay(track.url, 0).catch(() => {
    stopPreview();
    onError?.(`Não foi possível ouvir a prévia de: ${track.title}`);
  });
}

export function stopPreview() {
  if (!state) {
    return;
  }
  state = null;
  emit();
  window.player.previewStop();
}

export function usePreview() {
  return useSyncExternalStore(subscribe, getPreview);
}
