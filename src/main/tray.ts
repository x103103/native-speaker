import { Menu, Tray, app, dialog, shell, nativeImage } from 'electron';
import { join } from 'node:path';
import { LOG_DIR } from './config';
import { install, uninstall } from './services-installer';
import { log } from './logger';

let tray: Tray | null = null;

export function initTray(onUninstallComplete: () => void): void {
  const iconPath = app.isPackaged
    ? join(process.resourcesPath, 'tray-icon.png')
    : join(app.getAppPath(), 'resources', 'tray-icon.png');
  const image = nativeImage.createFromPath(iconPath);
  tray = new Tray(image.isEmpty() ? nativeImage.createEmpty() : image.resize({ width: 18, height: 18 }));
  tray.setToolTip('Improve Text');
  rebuildMenu(onUninstallComplete);
}

function rebuildMenu(onUninstallComplete: () => void): void {
  if (!tray) return;
  const menu = Menu.buildFromTemplate([
    {
      label: 'Reinstall service',
      click: async () => {
        try {
          await install();
        } catch (err) {
          log.error('Reinstall failed', err);
        }
      },
    },
    {
      label: 'Uninstall…',
      click: async () => {
        const res = await dialog.showMessageBox({
          type: 'warning',
          buttons: ['Cancel', 'Uninstall'],
          defaultId: 0,
          cancelId: 0,
          message: 'Uninstall Improve Text service?',
          detail:
            'This removes the Services menu entry and app data. The app itself stays in /Applications — drag it to Trash to finish.',
        });
        if (res.response !== 1) return;
        try {
          await uninstall();
        } catch (err) {
          log.error('Uninstall failed', err);
        }
        onUninstallComplete();
      },
    },
    { type: 'separator' },
    {
      label: 'Open logs',
      click: () => shell.openPath(LOG_DIR),
    },
    { type: 'separator' },
    { label: 'Quit', click: () => app.quit() },
  ]);
  tray.setContextMenu(menu);
}
