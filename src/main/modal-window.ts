import { BrowserWindow, screen } from 'electron';
import { join } from 'node:path';
import { IpcChannel, type ModalState } from '../shared/types';
import { APP_NAME } from './config';

const WIDTH = 480;
const HEIGHT = 360;

let win: BrowserWindow | null = null;

function rendererUrl(): string {
  if (process.env.VITE_DEV_SERVER_URL) return process.env.VITE_DEV_SERVER_URL;
  return `file://${join(__dirname, '..', 'renderer', 'index.html')}`;
}

function preloadPath(): string {
  return join(__dirname, '..', 'preload', 'preload.js');
}

function ensureWindow(): BrowserWindow {
  if (win && !win.isDestroyed()) return win;
  const cursor = screen.getCursorScreenPoint();
  const display = screen.getDisplayNearestPoint(cursor);
  win = new BrowserWindow({
    width: WIDTH,
    height: HEIGHT,
    x: Math.round(display.bounds.x + (display.bounds.width - WIDTH) / 2),
    y: Math.round(display.bounds.y + (display.bounds.height - HEIGHT) / 2),
    title: APP_NAME,
    frame: false,
    resizable: false,
    alwaysOnTop: true,
    show: false,
    skipTaskbar: true,
    titleBarStyle: 'hidden',
    vibrancy: 'sidebar',
    webPreferences: {
      preload: preloadPath(),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  win.loadURL(rendererUrl());
  win.once('ready-to-show', () => win?.show());
  win.on('closed', () => { win = null; });
  return win;
}

export function show(state: ModalState): void {
  const w = ensureWindow();
  const send = () => w.webContents.send(IpcChannel.StateUpdate, state);
  if (w.webContents.isLoading()) {
    w.webContents.once('did-finish-load', send);
  } else {
    send();
  }
  if (!w.isVisible()) w.show();
  w.focus();
}

export function close(): void {
  if (win && !win.isDestroyed()) win.close();
  win = null;
}
