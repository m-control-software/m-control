// Format-on-edit hook, shared by two agents:
//   - Claude Code: PostToolUse for Edit|Write|MultiEdit (.claude/settings.json);
//     stdin carries the path as `tool_input.file_path`.
//   - Cursor: afterFileEdit (.cursor/hooks.json); stdin carries `file_path`.
//
// Formats the file an agent just wrote with the repo's Prettier config, so
// `pnpm lint` never fails on formatting and diffs stay free of style noise.
// Only TS/JS the repo lints; never blocks the agent (always exits 0; problems
// go to stderr).

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { extname, sep } from 'node:path';

const FORMATTED = new Set(['.ts', '.mts', '.js', '.mjs']);

function readStdin() {
  try {
    // Cursor on Windows can put a BOM in front, and JSON.parse refuses one.
    const payload = JSON.parse(readFileSync(0, 'utf-8').replace(/^\uFEFF/, ''));
    if (typeof payload === 'object' && payload !== null) return payload;
  } catch {
    // Not the message of the error: it quotes the payload.
  }
  process.stderr.write(
    'format hook: could not read the payload, so no file was formatted\n'
  );
  return {};
}

const payload = readStdin();
const file = payload.tool_input?.file_path ?? payload.file_path;
if (
  typeof file !== 'string' ||
  !FORMATTED.has(extname(file)) ||
  file
    .split(/[\\/]/)
    .some((part) => part === 'node_modules' || part === 'dist') ||
  !existsSync(file)
) {
  process.exit(0);
}

try {
  const prettier = createRequire(
    new URL('../../package.json', import.meta.url)
  )('prettier');
  const source = readFileSync(file, 'utf-8');
  const options = (await prettier.resolveConfig(file)) ?? {};
  const formatted = await prettier.format(source, {
    ...options,
    filepath: file,
  });
  if (formatted !== source) writeFileSync(file, formatted);
} catch (err) {
  process.stderr.write(
    `format hook: could not format ${file.split(sep).pop()}: ${err instanceof Error ? err.message : String(err)}\n`
  );
}
