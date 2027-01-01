import * as fs from 'fs/promises';
import * as path from 'path';
import type { ConversationFiles } from '../claude-conversations';
import type { LogFiles } from '../claude-logs';
import { orNotThere } from './files';

/** The logs of the sessions in a config folder of Claude Code. */
export function logFilesIn(configDir: string): LogFiles & ConversationFiles {
  const projects = path.join(configDir, 'projects');
  return {
    folders: () => orNotThere(fs.readdir(projects)),
    async look(folder, name) {
      const found = await orNotThere(
        fs.lstat(path.join(projects, folder, name)).catch((err: unknown) => {
          // Not every name below `projects` is a folder.
          if ((err as NodeJS.ErrnoException).code === 'ENOTDIR') return null;
          throw err;
        })
      );
      return (
        found && {
          isFile: found.isFile(),
          bytes: found.size,
          changedAt: found.mtimeMs,
        }
      );
    },
    async readEnd(folder, name, bytes) {
      const log = await orNotThere(fs.open(path.join(projects, folder, name)));
      if (!log) return null;
      try {
        const { size } = await log.stat();
        const from = Math.max(0, size - bytes);
        // Never more than that, whatever somebody writes meanwhile: a log has no limit.
        const buffer = Buffer.alloc(size - from);
        const { bytesRead } = await log.read(buffer, 0, buffer.length, from);
        return {
          text: buffer.toString('utf-8', 0, bytesRead),
          isWhole: from === 0,
        };
      } finally {
        await log.close();
      }
    },
    async readAt(folder, name, from, bytes) {
      const log = await orNotThere(fs.open(path.join(projects, folder, name)));
      if (!log) return null;
      try {
        const buffer = Buffer.alloc(bytes);
        const { bytesRead } = await log.read(buffer, 0, bytes, from);
        return buffer.subarray(0, bytesRead);
      } finally {
        await log.close();
      }
    },
  };
}
