import { contextBridge, ipcRenderer } from 'electron';
import { IpcChannel, type ModalState } from '../shared/types';

contextBridge.exposeInMainWorld('improveText', {
  ready: () => ipcRenderer.invoke(IpcChannel.Ready),
  copy: (text: string) => ipcRenderer.invoke(IpcChannel.Copy, text),
  close: () => ipcRenderer.invoke(IpcChannel.Close),
  retry: () => ipcRenderer.invoke(IpcChannel.Retry),
  onState: (cb: (state: ModalState) => void) => {
    const listener = (_e: unknown, state: ModalState) => cb(state);
    ipcRenderer.on(IpcChannel.StateUpdate, listener);
    return () => ipcRenderer.removeListener(IpcChannel.StateUpdate, listener);
  },
});
