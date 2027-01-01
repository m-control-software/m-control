import * as path from 'path';
import {
  MControlConfig,
  configExists,
  loadConfig,
  resolveToolsRoots,
} from '@m-control/core';
import { findRoot } from './installation';

/**
 * Load global+project config if it exists; undefined otherwise.
 * Commands that require config (run) handle the missing case themselves.
 */
export function tryLoadConfig(): MControlConfig | undefined {
  if (!configExists()) return undefined;
  return loadConfig();
}

/**
 * The directories scanned for tool manifests, in priority order: the tools next
 * to this mctl (of its checkout, or of its installed version), then
 * config.paths.toolsRoots. M_CONTROL_TOOLS_ROOT replaces both.
 */
export function getToolsRoots(config?: MControlConfig): string[] {
  const root = findRoot();
  return resolveToolsRoots(config, root ? [path.join(root, 'tools')] : []);
}
