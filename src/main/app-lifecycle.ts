import { app, dialog } from 'electron';
import { improve, ClaudeNotFoundError, ClaudeExecError, ClaudeParseError } from './claude-client';
import * as installer from './services-installer';
import * as modal from './modal-window';
import { registerIpc } from './ipc';
import { initTray } from './tray';
import { log } from './logger';

let lastInput: string | null = null;
let busy = false;

function extractText(argv: readonly string[]): string {
  // electron passes flags first; selected text comes as the last positional arg from `open -a ... --args "..."`.
  const args = argv.slice(1).filter((a) => !a.startsWith('-') && a !== '.');
  return args.length ? args[args.length - 1] : '';
}

async function ensureInstalled(): Promise<void> {
  if (installer.isInstalled()) return;
  try {
    await installer.install();
    log.info('Service installed.');
  } catch (err) {
    log.error('Service install failed', err);
    dialog.showErrorBox(
      'Improve Text',
      'Could not install the Services menu entry. See ~/Library/Logs/ImproveText/main.log',
    );
  }
}

async function runImprove(text: string): Promise<void> {
  log.info(`runImprove called, text length=${text.length}`);
  if (!text.trim()) {
    modal.show({ kind: 'error', message: 'No text was selected.', canRetry: false });
    return;
  }
  if (busy) {
    log.warn('runImprove: busy, dropping invocation');
    return;
  }
  busy = true;
  lastInput = text;
  modal.show({ kind: 'loading' });
  try {
    const { options } = await improve(text);
    modal.show({ kind: 'result', options, original: text });
  } catch (err) {
    if (err instanceof ClaudeNotFoundError) {
      modal.show({
        kind: 'error',
        message: 'Claude Code CLI not found. Install: https://docs.anthropic.com/claude/claude-code',
        canRetry: false,
      });
    } else if (err instanceof ClaudeExecError) {
      modal.show({
        kind: 'error',
        message: `Claude failed (exit ${err.code}):\n${err.stderr.slice(-500)}`,
        canRetry: true,
      });
    } else if (err instanceof ClaudeParseError) {
      modal.show({
        kind: 'error',
        message: `Couldn't parse response:\n${err.raw.slice(-500)}`,
        canRetry: true,
      });
    } else {
      log.error('Unexpected improve failure', err);
      modal.show({ kind: 'error', message: 'Unexpected error. See logs.', canRetry: true });
    }
  } finally {
    busy = false;
  }
}

export function start(): void {
  const gotLock = app.requestSingleInstanceLock();
  if (!gotLock) {
    app.quit();
    return;
  }

  app.on('second-instance', (_evt, argv) => {
    log.info(`second-instance argv: ${JSON.stringify(argv)}`);
    const text = extractText(argv);
    log.info(`second-instance extracted text length=${text.length}`);
    void runImprove(text);
  });

  app.whenReady().then(async () => {
    log.info(`ready; process.argv: ${JSON.stringify(process.argv)}`);
    if (process.platform === 'darwin') app.dock?.hide();
    await ensureInstalled();

    registerIpc({
      getState: () => modal.getState(),
      onCopy: () => modal.close(),
      onClose: () => modal.close(),
      onRetry: () => {
        if (lastInput !== null) void runImprove(lastInput);
      },
    });

    initTray(() => {
      modal.close();
      app.quit();
    });

    const cold = extractText(process.argv);
    if (cold) void runImprove(cold);
  });

  // No window-all-closed handler: macOS default keeps the app alive after windows close,
  // which is what we want for a tray-only agent.
}
