import { ipcRenderer } from "electron";

import { AudioCaptureManagerPreload } from "../preload/managers/AudioCaptureManagerPreload";

const audioCaptureManager = new AudioCaptureManagerPreload();

ipcRenderer.on(
  "AUDIO_CAPTURE_START_BROWSER_VIEW_STREAM",
  (_, viewId: number, mediaSourceId: string) => {
    audioCaptureManager.startBrowserViewStream(viewId, mediaSourceId);
  }
);

ipcRenderer.on(
  "AUDIO_CAPTURE_STOP_BROWSER_VIEW_STREAM",
  (_, viewId: number) => {
    audioCaptureManager.stopBrowserViewStream(viewId);
  }
);

ipcRenderer.on(
  "AUDIO_CAPTURE_BROWSER_VIEW_MUTED",
  (_, viewId: number, muted: boolean) => {
    audioCaptureManager.setMuted(viewId, muted);
  }
);

ipcRenderer.on(
  "AUDIO_CAPTURE_PREVIEW_PLAY",
  (_, data: Uint8Array, offset: number, volume: number) => {
    audioCaptureManager.playPreview(data, offset, volume).catch((error) => {
      console.error("Unable to play preview");
      console.error(error);
    });
  }
);

ipcRenderer.on("AUDIO_CAPTURE_PREVIEW_STOP", () => {
  audioCaptureManager.stopPreview();
});

ipcRenderer.on("AUDIO_CAPTURE_PREVIEW_SEEK", (_, offset: number) => {
  audioCaptureManager.seekPreview(offset);
});

ipcRenderer.on("AUDIO_CAPTURE_PREVIEW_VOLUME", (_, volume: number) => {
  audioCaptureManager.setPreviewVolume(volume);
});

ipcRenderer.on("AUDIO_CAPTURE_SET_LOOPBACK", (_, loopback: boolean) => {
  audioCaptureManager.setLoopback(loopback);
});

ipcRenderer.on(
  "AUDIO_CAPTURE_START_EXTERNAL_AUDIO_CAPTURE",
  (_, deviceId: string) => {
    audioCaptureManager.startExternalAudioCapture(deviceId);
  }
);

ipcRenderer.on(
  "AUDIO_CAPTURE_STOP_EXTERNAL_AUDIO_CAPTURE",
  (_, deviceId: string) => {
    audioCaptureManager.stopExternalAudioCapture(deviceId);
  }
);

ipcRenderer.on(
  "AUDIO_CAPTURE_START",
  (_, streamingMode: "lowLatency" | "performance") => {
    audioCaptureManager.start(streamingMode);
  }
);
