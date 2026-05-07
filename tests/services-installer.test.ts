import { describe, it, expect, vi } from 'vitest';
import {
  isInstalledWith,
  installWith,
  uninstallWith,
  type Deps,
} from '../src/main/services-installer';

function makeDeps(overrides: Partial<Deps> = {}): Deps {
  return {
    existsSync: vi.fn(() => false),
    rmSync: vi.fn(),
    cpSync: vi.fn(),
    mkdirSync: vi.fn(),
    runPbs: vi.fn(async () => {}),
    sourceWorkflow: '/app/Resources/ImproveText.workflow',
    targetWorkflow: '/Users/u/Library/Services/ImproveText.workflow',
    servicesDir: '/Users/u/Library/Services',
    ...overrides,
  };
}

describe('services-installer', () => {
  it('isInstalled returns false when target missing', () => {
    const deps = makeDeps({ existsSync: vi.fn(() => false) });
    expect(isInstalledWith(deps)).toBe(false);
  });

  it('isInstalled returns true when target exists', () => {
    const deps = makeDeps({ existsSync: vi.fn(() => true) });
    expect(isInstalledWith(deps)).toBe(true);
  });

  it('install creates services dir, copies workflow, runs pbs', async () => {
    const deps = makeDeps();
    await installWith(deps);
    expect(deps.mkdirSync).toHaveBeenCalledWith(deps.servicesDir, { recursive: true });
    expect(deps.cpSync).toHaveBeenCalledWith(deps.sourceWorkflow, deps.targetWorkflow, { recursive: true });
    expect(deps.runPbs).toHaveBeenCalledOnce();
  });

  it('install is idempotent: removes existing target before copy', async () => {
    const deps = makeDeps({ existsSync: vi.fn(() => true) });
    await installWith(deps);
    expect(deps.rmSync).toHaveBeenCalledWith(deps.targetWorkflow, { recursive: true, force: true });
    expect(deps.cpSync).toHaveBeenCalled();
  });

  it('uninstall removes target and runs pbs', async () => {
    const deps = makeDeps({ existsSync: vi.fn(() => true) });
    await uninstallWith(deps);
    expect(deps.rmSync).toHaveBeenCalledWith(deps.targetWorkflow, { recursive: true, force: true });
    expect(deps.runPbs).toHaveBeenCalledOnce();
  });

  it('uninstall is a no-op if target missing', async () => {
    const deps = makeDeps({ existsSync: vi.fn(() => false) });
    await uninstallWith(deps);
    expect(deps.rmSync).not.toHaveBeenCalled();
    expect(deps.runPbs).not.toHaveBeenCalled();
  });
});
