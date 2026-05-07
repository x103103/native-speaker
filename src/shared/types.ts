export type ImproveOption = string;

export type ModalState =
  | { kind: 'loading' }
  | { kind: 'result'; options: ImproveOption[]; original: string }
  | { kind: 'error'; message: string; canRetry: boolean };

export const IpcChannel = {
  StateUpdate: 'modal:state-update',
  Ready: 'modal:ready',
  Copy: 'modal:copy',
  Close: 'modal:close',
  Retry: 'modal:retry',
} as const;

export type IpcChannelName = (typeof IpcChannel)[keyof typeof IpcChannel];

declare global {
  interface Window {
    improveText: {
      ready: () => Promise<ModalState>;
      copy: (text: string) => Promise<void>;
      close: () => Promise<void>;
      retry: () => Promise<void>;
      onState: (cb: (state: ModalState) => void) => () => void;
    };
  }
}
