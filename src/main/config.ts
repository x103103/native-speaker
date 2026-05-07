import { homedir } from 'node:os';
import { join } from 'node:path';

export const APP_NAME = 'Improve Text';
export const APP_ID = 'ImproveText';
export const CLAUDE_BIN = 'claude';
export const CLAUDE_MODEL = 'haiku';

export const SERVICES_DIR = join(homedir(), 'Library', 'Services');
export const WORKFLOW_NAME = 'ImproveText.workflow';
export const INSTALLED_WORKFLOW_PATH = join(SERVICES_DIR, WORKFLOW_NAME);
export const PBS_BIN = '/System/Library/CoreServices/pbs';

export const APP_SUPPORT_DIR = join(homedir(), 'Library', 'Application Support', APP_ID);
export const LOG_DIR = join(homedir(), 'Library', 'Logs', APP_ID);
export const LOG_FILE = join(LOG_DIR, 'main.log');
export const CONFIG_FILE = join(APP_SUPPORT_DIR, 'config.json');
