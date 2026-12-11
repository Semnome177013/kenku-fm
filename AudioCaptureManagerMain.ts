import { BrowserWindow, ipcMain, webContents } from "electron";
import { TypedEmitter } from "tiny-typed-emitter";
import { Readable } from "stream";
import { WebSocketServer, WebSocket } from "ws";
import prism from "prism-media";
import { promises as fs } from "fs";

/** Converte o endereço de faixa do Kenku (file://C:/... ou caminho) em caminho de arquivo */
function filePathFromUrl(url: string): string {
  let p = decodeURIComponent(url.replace(/^file:\/\//, ""));
  if (/^\/[A-Za-z]:/.test(p)) p = p.slice(1);
  return p;
}

/** Lê o áudio da prévia (arquivo local ou http) */
async function loadPreviewAudio(url: string): Promise<Uint8Array> {
  if (/^https?:\/\//i.test(url)) {
    const response = await fetch(url);
    return new Uint8Array(await response.arrayBuffer());
  }
  return new Uint8Array(await fs.readFile(filePathFromUrl(url)));
}

declare const AUDIO_CAPTURE_WINDOW_WEBPACK_ENTRY: string;
declare const AUDIO_CAPTURE_WINDOW_PRELOAD_WEBPACK_ENTRY: string;

interface AudioCaptureManagerEvents {
  streamStart: (stream: Readable) => void;
  streamEnd: () => void;
}

/**
 * Manager to capture audio from browser views and external audio devices
 * This class is to be run on the main thread
 * For the render thread counterpart see `AudioCaptureManagerPreload.ts`
 */
export class AudioCaptureManagerMain extends TypedEmitter<AudioCaptureManagerEvents> {
  _browserWindow: BrowserWindow;
  _encoder?: prism.opus.Encoder;
  _wss: WebSocketServer;

  constructor() {
    super();
    this._browserWindow = new BrowserWindow({
      webPreferences: {
        preload: AUDIO_CAPTURE_WINDOW_PRELOAD_WEBPACK_ENTRY,
        // Disable sandbox for the audio capture window
        // This allows us to use a web worker in the preload script
        // https://github.com/electron/forge/issues/2931
        // This has little security concerns as we don't load any third party
        // content in the capture window
        sandbox: false,
      },
      minimizable: false,
      frame: false,
      show: false
    });
    this._browserWindow.webContents.loadURL(AUDIO_CAPTURE_WINDOW_WEBPACK_ENTRY);
    this._wss = new WebSocketServer({ port: 0 });

    ipcMain.on("AUDIO_CAPTURE_START", this._handleStart);
    ipcMain.on("AUDIO_CAPTURE_SET_LOOPBACK", this._handleSetLoopback);
    ipcMain.on("AUDIO_CAPTURE_SET_MUTED", this._handleSetMuted);
    ipcMain.on(
      "AUDIO_CAPTURE_START_EXTERNAL_AUDIO_CAPTURE",
      this._handleStartExternalAudioCapture
    );
    ipcMain.on(
      "AUDIO_CAPTURE_STOP_EXTERNAL_AUDIO_CAPTURE",
      this._handleStopExternalAudioCapture
    );
    ipcMain.on("AUDIO_CAPTURE_STREAM_START", this._handleStreamStart);
    ipcMain.on("AUDIO_CAPTURE_STREAM_END", this._handleStreamEnd);
    ipcMain.handle(
      "AUDIO_CAPTURE_GET_WEBSOCKET_ADDRESS",
      this._handleGetWebsocketAddress
    );
    ipcMain.on(
      "AUDIO_CAPTURE_START_BROWSER_VIEW_STREAM",
      this._handleStartBrowserViewStream
    );
    ipcMain.on(
      "AUDIO_CAPTURE_STOP_BROWSER_VIEW_STREAM",
      this._handleStopBrowserViewStream
    );

    // Modo fone: prévia da próxima música só no fone do mestre (não vai para o Discord)
    ipcMain.handle("PLAYER_PREVIEW_PLAY", this._handlePreviewPlay);
    ipcMain.on("PLAYER_PREVIEW_STOP", this._handlePreviewStop);
    ipcMain.on("PLAYER_PREVIEW_SEEK", this._handlePreviewSeek);
    ipcMain.on("PLAYER_PREVIEW_VOLUME", this._handlePreviewVolume);

    this._wss.on("connection", this._handleWebsocketConnection);
  }

  destroy() {
    ipcMain.removeHandler("PLAYER_PREVIEW_PLAY");
    ipcMain.off("PLAYER_PREVIEW_STOP", this._handlePreviewStop);
    ipcMain.off("PLAYER_PREVIEW_SEEK", this._handlePreviewSeek);
    ipcMain.off("PLAYER_PREVIEW_VOLUME", this._handlePreviewVolume);
    ipcMain.off("AUDIO_CAPTURE_START", this._handleStart);
    ipcMain.off("AUDIO_CAPTURE_SET_LOOPBACK", this._handleSetLoopback);
    ipcMain.off("AUDIO_CAPTURE_SET_MUTED", this._handleSetMuted);
    ipcMain.off(
      "AUDIO_CAPTURE_START_EXTERNAL_AUDIO_CAPTURE",
      this._handleStartExternalAudioCapture
    );
    ipcMain.off(
      "AUDIO_CAPTURE_STOP_EXTERNAL_AUDIO_CAPTURE",
      this._handleStopExternalAudioCapture
    );
    ipcMain.off("AUDIO_CAPTURE_STREAM_START", this._handleStreamStart);
    ipcMain.off("AUDIO_CAPTURE_STREAM_END", this._handleStreamEnd);
    ipcMain.removeHandler("AUDIO_CAPTURE_GET_WEBSOCKET_ADDRESS");
    ipcMain.off(
      "AUDIO_CAPTURE_START_BROWSER_VIEW_STREAM",
      this._handleStartBrowserViewStream
    );
    ipcMain.off(
      "AUDIO_CAPTURE_STOP_BROWSER_VIEW_STREAM",
      this._handleStopBrowserViewStream
    );
    this._browserWindow.webContents.close();
    (this._browserWindow.webContents as any).destroy();
    this._handleStreamEnd();
    this._wss.close();
  }

  _handleWebsocketConnection = (ws: WebSocket) => {
    ws.on("message", this._handleStreamData);
  };

  _handleStart = (
    _: Electron.IpcMainEvent,
    streamingMode: "lowLatency" | "performance"
  ) => {
    this._browserWindow.webContents.send("AUDIO_CAPTURE_START", streamingMode);
  };

  _handlePreviewPlay = async (
    _: Electron.IpcMainInvokeEvent,
    url: string,
    offset: number,
    volume: number
  ): Promise<boolean> => {
    const data = await loadPreviewAudio(url);
    this._browserWindow.webContents.send(
      "AUDIO_CAPTURE_PREVIEW_PLAY",
      data,
      offset || 0,
      volume ?? 1
    );
    return true;
  };

  _handlePreviewStop = () => {
    this._browserWindow.webContents.send("AUDIO_CAPTURE_PREVIEW_STOP");
  };

  _handlePreviewSeek = (_: Electron.IpcMainEvent, offset: number) => {
    this._browserWindow.webContents.send("AUDIO_CAPTURE_PREVIEW_SEEK", offset);
  };

  _handlePreviewVolume = (_: Electron.IpcMainEvent, volume: number) => {
    this._browserWindow.webContents.send("AUDIO_CAPTURE_PREVIEW_VOLUME", volume);
  };

  _handleSetLoopback = (_: Electron.IpcMainEvent, loopback: boolean) => {
    this._browserWindow.webContents.send("AUDIO_CAPTURE_SET_LOOPBACK", loopback);
  };

  _handleSetMuted = (
    _: Electron.IpcMainEvent,
    viewId: number,
    muted: boolean
  ) => {
    this._browserWindow.webContents.send(
      "AUDIO_CAPTURE_BROWSER_VIEW_MUTED",
      viewId,
      muted
    );
  };

  _handleStartExternalAudioCapture = (
    _: Electron.IpcMainEvent,
    deviceId: string
  ) => {
    this._browserWindow.webContents.send(
      "AUDIO_CAPTURE_START_EXTERNAL_AUDIO_CAPTURE",
      deviceId
    );
  };

  _handleStopExternalAudioCapture = (
    _: Electron.IpcMainEvent,
    deviceId: string
  ) => {
    this._browserWindow.webContents.send(
      "AUDIO_CAPTURE_STOP_EXTERNAL_AUDIO_CAPTURE",
      deviceId
    );
  };

  _handleStreamStart = (
    _: Electron.IpcMainEvent,
    channels: number,
    frameSize: number,
    sampleRate: number
  ) => {
    this._encoder?.end();

    // Create a pipeline for converting raw PCM data into opus packets
    const encoder = new prism.opus.Encoder({
      channels: channels,
      frameSize: frameSize,
      rate: sampleRate,
    });
    this._encoder = encoder;

    // Setup any listener streams
    this.emit("streamStart", encoder);
  };

  _handleStreamData = async (data: Buffer) => {
    this._encoder?.write(data);
  };

  _handleStreamEnd = () => {
    this._encoder?.end();
    this._encoder = undefined;
    this.emit("streamEnd");
  };

  _handleGetWebsocketAddress = async () => {
    return this._wss.address();
  };

  _handleStartBrowserViewStream = (
    _: Electron.IpcMainEvent,
    viewId: number
  ) => {
    const contents = webContents.fromId(viewId);
    const mediaSourceId = contents.getMediaSourceId(
      this._browserWindow.webContents
    );
    this._browserWindow.webContents.send(
      "AUDIO_CAPTURE_START_BROWSER_VIEW_STREAM",
      viewId,
      mediaSourceId
    );
  };

  _handleStopBrowserViewStream = (_: Electron.IpcMainEvent, viewId: number) => {
    this._browserWindow.webContents.send(
      "AUDIO_CAPTURE_STOP_BROWSER_VIEW_STREAM",
      viewId
    );
  };
}
