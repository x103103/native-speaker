import { cpSync, existsSync, mkdirSync, rmSync } from 'node:fs';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { join } from 'node:path';
import {
  INSTALLED_WORKFLOW_PATH,
  PBS_BIN,
  SERVICES_DIR,
  WORKFLOW_NAME,
} from './config';

const execFileAsync = promisify(execFile);

export interface Deps {
  existsSync: (p: string) => boolean;
  rmSync: (p: string, opts: { recursive: boolean; force: boolean }) => void;
  cpSync: (src: string, dest: string, opts: { recursive: boolean }) => void;
  mkdirSync: (p: string, opts: { recursive: boolean }) => void;
  runPbs: () => Promise<void>;
  sourceWorkflow: string;
  targetWorkflow: string;
  servicesDir: string;
}

export function isInstalledWith(d: Deps): boolean {
  return d.existsSync(d.targetWorkflow);
}

export async function installWith(d: Deps): Promise<void> {
  d.mkdirSync(d.servicesDir, { recursive: true });
  if (d.existsSync(d.targetWorkflow)) {
    d.rmSync(d.targetWorkflow, { recursive: true, force: true });
  }
  d.cpSync(d.sourceWorkflow, d.targetWorkflow, { recursive: true });
  await d.runPbs();
}

export async function uninstallWith(d: Deps): Promise<void> {
  if (!d.existsSync(d.targetWorkflow)) return;
  d.rmSync(d.targetWorkflow, { recursive: true, force: true });
  await d.runPbs();
}

function resolveSourceWorkflow(): string {
  // Lazy require: importing 'electron' at module top breaks vitest.
  const { app } = require('electron') as typeof import('electron');
  const candidate = app.isPackaged
    ? join(process.resourcesPath, WORKFLOW_NAME)
    : join(app.getAppPath(), 'resources', WORKFLOW_NAME);
  return candidate;
}

function defaultDeps(): Deps {
  return {
    existsSync,
    rmSync,
    cpSync,
    mkdirSync,
    runPbs: async () => {
      await execFileAsync(PBS_BIN, ['-update']);
    },
    sourceWorkflow: resolveSourceWorkflow(),
    targetWorkflow: INSTALLED_WORKFLOW_PATH,
    servicesDir: SERVICES_DIR,
  };
}

export const isInstalled = (): boolean => isInstalledWith(defaultDeps());
export const install = (): Promise<void> => installWith(defaultDeps());
export const uninstall = (): Promise<void> => uninstallWith(defaultDeps());
