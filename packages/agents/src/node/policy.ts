import { spawn } from 'child_process';
import * as fs from 'fs/promises';
import * as path from 'path';
import { MControlError } from '@m-control/core';
import type { PolicySource } from '../claude-policy';
import { orNotThere } from './files';
import type { Env } from './powershell';

const KEYS = [
  'HKLM\\SOFTWARE\\Policies\\ClaudeCode',
  'HKCU\\SOFTWARE\\Policies\\ClaudeCode',
];
const REG_MS = 5_000;

/** The files that can have a policy of Claude Code. */
export async function fileSources(
  configDir: string,
  env: Env,
  platform: NodeJS.Platform,
  managed = managedDirOf(env, platform)
): Promise<PolicySource[]> {
  const file = (place: PolicySource['place'], name: string): PolicySource => ({
    place,
    read: () => orNotThere(fs.readFile(name, 'utf-8')),
  });
  const parts = path.join(managed, 'managed-settings.d');
  const names = await orNotThere(fs.readdir(parts)).catch(() => null);
  return [
    file('server', path.join(configDir, 'remote-settings.json')),
    file('computer', path.join(managed, 'managed-settings.json')),
    // A folder is no file, so one that is there and cannot be listed counts as not read.
    ...(names === null
      ? [file('computer', parts)]
      : names
          .filter((name) => name.endsWith('.json') && !name.startsWith('.'))
          .map((name) => file('computer', path.join(parts, name)))),
  ];
}

/** The keys that can have one. Each is asked once, and then it remembers the answer. */
export const registrySources = (
  env: Env,
  platform: NodeJS.Platform
): PolicySource[] =>
  (platform === 'win32' ? KEYS : []).map((key) => {
    let answer: Promise<string | null> | undefined;
    return {
      place: 'registry',
      read: () => (answer ??= registryValue(env, key)),
    };
  });

function managedDirOf(env: Env, platform: NodeJS.Platform): string {
  if (platform === 'win32')
    return path.join(env['ProgramFiles'] || 'C:\\Program Files', 'ClaudeCode');
  return platform === 'darwin'
    ? '/Library/Application Support/ClaudeCode'
    : '/etc/claude-code';
}

/** null also when nobody may look: reg.exe says both with the same code, and its words are in the language of Windows. */
export function registryValue(env: Env, key: string): Promise<string | null> {
  const reg = path.win32.join(
    env['SystemRoot'] || 'C:\\Windows',
    'System32',
    'reg.exe'
  );
  return new Promise((resolve, reject) => {
    const unread = () =>
      reject(
        new MControlError('The registry cannot be read.', 'REGISTRY_FAULT')
      );
    const child = spawn(reg, ['query', key, '/v', 'Settings'], {
      windowsHide: true,
      timeout: REG_MS,
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    let text = '';
    child.stdout.setEncoding('latin1').on('data', (part) => (text += part));
    child.on('error', unread);
    child.on('close', (code) => {
      if (code === 0) resolve(text);
      else if (code === 1) resolve(null);
      else unread();
    });
  });
}
