import { clipboard, ipcMain } from 'electron';
import { IpcChannel } from '../shared/types';

export interface IpcWiring {
  onCopy: (text: string) => void;
  onClose: () => void;
  onRetry: () => void;
}

export function registerIpc(w: IpcWiring): void {
  ipcMain.handle(IpcChannel.Copy, (_evt, text: string) => {
    clipboard.writeText(text);
    w.onCopy(text);
  });
  ipcMain.handle(IpcChannel.Close, () => w.onClose());
  ipcMain.handle(IpcChannel.Retry, () => w.onRetry());
}
