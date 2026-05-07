import { clipboard, ipcMain } from 'electron';
import { IpcChannel, type ModalState } from '../shared/types';

export interface IpcWiring {
  getState: () => ModalState;
  onCopy: (text: string) => void;
  onClose: () => void;
  onRetry: () => void;
}

export function registerIpc(w: IpcWiring): void {
  ipcMain.handle(IpcChannel.Ready, () => w.getState());
  ipcMain.handle(IpcChannel.Copy, (_evt, text: string) => {
    clipboard.writeText(text);
    w.onCopy(text);
  });
  ipcMain.handle(IpcChannel.Close, () => w.onClose());
  ipcMain.handle(IpcChannel.Retry, () => w.onRetry());
}
