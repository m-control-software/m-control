import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import { MControlConfig, ToolManifest, CONFIG_VERSION } from './types';
import { describeType } from './describe-type';
import { ConfigError } from './errors';
import { uniqueRoots } from './tools-roots';

// ---------------------------------------------------------------------------
// Paths
// ---------------------------------------------------------------------------

/** The home folder of the user. */
export function homeFolder(): string {
  // On Windows, prefer USERPROFILE over os.homedir() for consistency with
  // existing PowerShell tooling in the project.
  return process.platform === 'win32'
    ? (process.env['USERPROFILE'] ?? os.homedir())
    : os.homedir();
}

/** Global config dir: ~/.m-control/ */
function globalConfigDir(home = homeFolder()): string {
  return path.join(home, '.m-control');
}

export function globalConfigPath(home?: string): string {
  return path.join(globalConfigDir(home), 'config.json');
}

/** Project-local config: <cwd>/.m-control/config.json — optional, merged over global. */
export function projectConfigPath(cwd: string = process.cwd()): string {
  return path.join(cwd, '.m-control', 'config.json');
}

// ---------------------------------------------------------------------------
// Template written on first init
// ---------------------------------------------------------------------------

/**
 * Deliberately tool-agnostic: `tools` is an open schema, and a section here
 * would be a tool-specific key in core that goes stale when the tool changes
 * (or never existed). Each tool documents its keys in its README, and
 * `mctl doctor` names the required ones that are missing.
 */
const CONFIG_TEMPLATE: MControlConfig = {
  configVersion: CONFIG_VERSION,
  tools: {},
  paths: {
    toolsRoots: [],
  },
};

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

export function configExists(): boolean {
  return fs.existsSync(globalConfigPath());
}

/**
 * Write the default config template to the global config path.
 * No-op if the file already exists (preserves user edits).
 */
export function initConfig(): void {
  const dir = globalConfigDir();
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  const p = globalConfigPath();
  if (!fs.existsSync(p)) {
    fs.writeFileSync(p, JSON.stringify(CONFIG_TEMPLATE, null, 2), 'utf-8');
  }
}

/**
 * Load and merge config layers:
 *   1. Global:  ~/.m-control/config.json   (required)
 *   2. Project: <cwd>/.m-control/config.json (optional — merged over global)
 *
 * Merge strategy: `tools`, `runtimes` and `timeouts` are merged per key, the
 * project winning; a project `paths` replaces the global one. A project
 * timeout that no run can use counts as not set.
 * Both layers are validated for configVersion before merging.
 *
 * @param cwd  Working directory for project config resolution (default: process.cwd())
 */
export function loadConfig(cwd?: string): MControlConfig {
  const global = loadLayer(globalConfigPath(), 'global');

  const projectPath = projectConfigPath(cwd);
  if (fs.existsSync(projectPath)) {
    const project = loadLayer(projectPath, 'project');
    return mergeConfigs(global, project);
  }

  return global;
}

/**
 * The user config alone, for what does not belong to a project, such as `agents`. null: there is
 * no file. It throws a ConfigError for one that cannot be read, is no JSON object or has another
 * configVersion.
 *
 * It judges no section, so whoever takes one checks it. A mistake in `paths` must not take away
 * what has nothing to do with it.
 */
export function loadUserConfig(
  home?: string
): Readonly<Record<string, unknown>> | null {
  const file = globalConfigPath(home);
  try {
    fs.statSync(file);
  } catch (err) {
    // Any other error, such as a folder that nobody may open, is told by the read.
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return null;
  }
  return readLayer(file, 'global');
}

/**
 * Extract a flat key-value map of config values for a tool.
 * Used to build `RunContext.config` passed to tool processes.
 *
 * Keys are dot-paths resolved against the `tools` section of the config
 * (NOT the config root) — tool authors write "azdo.token", not
 * "tools.azdo.token".
 *
 * @example
 * extractToolConfig(config, ['azdo.token', 'azdo.organization'])
 * // => { 'azdo.token': 'pat-xxx', 'azdo.organization': 'myorg' }
 */
export function extractToolConfig(
  config: MControlConfig,
  keys: string[]
): Record<string, unknown> {
  const result: Record<string, unknown> = {};

  for (const key of keys) {
    const parts = key.split('.');
    let value: unknown = config.tools;
    for (const part of parts) {
      if (value == null || typeof value !== 'object') {
        value = undefined;
        break;
      }
      value = (value as Record<string, unknown>)[part];
    }
    result[key] = value;
  }

  return result;
}

/**
 * Built-in run budget, used when neither the manifest nor the config says
 * otherwise. Kept here so core and the CLI cannot drift apart.
 */
export const DEFAULT_TIMEOUT_MS = 30_000;

/**
 * Whether a configured or declared budget can be used. Anything else counts as
 * not set: a zero budget, for one, would kill every run instantly.
 */
function isUsableTimeout(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0;
}

/**
 * Resolve the wall-clock budget for one run.
 *
 * Precedence, highest first:
 *   1. config.timeouts.tools[id] - the user's explicit decision for this tool
 *   2. manifest.timeoutMs        - what the tool author says it costs
 *   3. config.timeouts.default   - the user's blanket preference
 *   4. DEFAULT_TIMEOUT_MS
 *
 * A tool declaring more than the configured default is honoured: the default
 * is a floor for tools that never said what they need, not a cap on the ones
 * that did. Unusable values are skipped, see isUsableTimeout.
 */
export function resolveTimeoutMs(
  manifest: ToolManifest,
  config: MControlConfig
): number {
  const perTool = config.timeouts?.tools?.[manifest.id];
  if (isUsableTimeout(perTool)) return perTool;
  if (isUsableTimeout(manifest.timeoutMs)) return manifest.timeoutMs;
  if (isUsableTimeout(config.timeouts?.default)) {
    return config.timeouts.default;
  }
  return DEFAULT_TIMEOUT_MS;
}

/**
 * The keys a tool says it cannot run without, that this machine does not
 * supply. Empty list means the tool is fully configured.
 *
 * A key present but empty counts as missing: `""` in config is almost always
 * a half-finished edit, not a deliberate value.
 */
export function missingRequiredConfig(
  manifest: ToolManifest,
  config: MControlConfig
): string[] {
  const required = manifest.requiredConfig ?? [];
  if (required.length === 0) return [];
  const supplied = extractToolConfig(config, required);
  return required.filter((key) => {
    const v = supplied[key];
    return v === undefined || v === null || v === '';
  });
}

/**
 * The config keys a tool is allowed to see: everything its manifest declares,
 * required or optional.
 *
 * A tool only receives keys it declares, so a key read but never declared is
 * silently undefined at runtime. Keeping the union rule here means callers
 * cannot accidentally honour one list and forget the other.
 */
export function declaredConfigKeys(manifest: ToolManifest): string[] {
  const seen = new Set<string>([
    ...(manifest.requiredConfig ?? []),
    ...(manifest.optionalConfig ?? []),
  ]);
  return [...seen];
}

/**
 * Resolve the list of directories to scan for tool manifests.
 *
 * M_CONTROL_TOOLS_ROOT (several paths joined with path.delimiter), when set,
 * is the whole list. Otherwise it is ownRoots, then config.paths.toolsRoots.
 * The order matters: the first root wins when two hold the same tool id.
 *
 * Roots that name the same directory in two spellings count once (see
 * uniqueRoots). Missing directories are fine — discovery treats them as empty.
 *
 * @param ownRoots  The tools that belong to the caller: those of its checkout,
 *                  or of its installed version (ADR-0016).
 */
export function resolveToolsRoots(
  config: MControlConfig | undefined,
  ownRoots: string[] = []
): string[] {
  const fromEnv = (process.env['M_CONTROL_TOOLS_ROOT'] ?? '')
    .split(path.delimiter)
    .map((p) => p.trim())
    .filter((p) => p.length > 0);
  if (fromEnv.length > 0) {
    return uniqueRoots(fromEnv);
  }

  return uniqueRoots([...ownRoots, ...(config?.paths?.toolsRoots ?? [])]);
}

/**
 * Save config to the global path.
 * Does NOT validate before saving — caller is responsible.
 */
export function saveConfig(config: MControlConfig): void {
  const dir = globalConfigDir();
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  fs.writeFileSync(
    globalConfigPath(),
    JSON.stringify(config, null, 2),
    'utf-8'
  );
}

// ---------------------------------------------------------------------------
// Internal
// ---------------------------------------------------------------------------

function loadLayer(
  filePath: string,
  layer: 'global' | 'project'
): MControlConfig {
  if (!fs.existsSync(filePath)) {
    if (layer === 'global') {
      throw new ConfigError(
        `Global config not found at ${filePath}. Run 'mctl init' to create it.`
      );
    }
    throw new ConfigError(`Project config not found at ${filePath}.`);
  }
  return validateSections(readLayer(filePath, layer), filePath, layer);
}

/** The object of one file, whose sections nobody has looked at. */
function readLayer(
  filePath: string,
  layer: 'global' | 'project'
): Record<string, unknown> {
  let raw: string;
  try {
    raw = fs.readFileSync(filePath, 'utf-8');
  } catch (err) {
    throw new ConfigError(
      `Cannot read ${layer} config at ${filePath}: ${err instanceof Error ? err.message : String(err)}`
    );
  }

  let parsed: unknown;
  try {
    // Windows PowerShell 5.1 and some editors start the file with a BOM.
    parsed = JSON.parse(raw.replace(/^\uFEFF/, ''));
  } catch (err) {
    // The config holds tokens, and JSON.parse quotes the text around the
    // error. Neither its message nor the error itself may leave this function.
    throw new ConfigError(
      `Invalid JSON in ${layer} config at ${filePath}${jsonErrorPosition(err)}. ` +
        `Fix it in a text editor and save it as UTF-8.`
    );
  }

  return validateVersion(parsed, filePath, layer);
}

/**
 * Where JSON.parse stopped, as ` (line 3 column 5)`, or '' when Node does not
 * say. Takes only the two numbers at the very end of the message: a message
 * that quotes the file ends differently.
 */
function jsonErrorPosition(err: unknown): string {
  const message = err instanceof Error ? err.message : '';
  return / \(line \d+ column \d+\)$/.exec(message)?.[0] ?? '';
}

function validateVersion(
  raw: unknown,
  filePath: string,
  layer: string
): Record<string, unknown> {
  if (typeof raw !== 'object' || raw === null) {
    throw new ConfigError(
      `${layer} config at ${filePath}: root must be a JSON object`
    );
  }

  const obj = raw as Record<string, unknown>;

  const version = obj['configVersion'];
  if (version !== CONFIG_VERSION) {
    // Anything but a number may be a misplaced token, so only its type is shown.
    const shown =
      typeof version === 'number' ? String(version) : describeType(version);
    throw new ConfigError(
      `${layer} config at ${filePath}: unsupported configVersion: ${shown}. ` +
        `Expected the number ${CONFIG_VERSION}. ` +
        `If you upgraded m-control, update your config file manually or delete it and run 'mctl init'.`
    );
  }
  return obj;
}

function validateSections(
  obj: Record<string, unknown>,
  filePath: string,
  layer: string
): MControlConfig {
  const problem =
    findPathsProblem(obj['paths']) ?? findRuntimesProblem(obj['runtimes']);
  if (problem) {
    throw new ConfigError(
      `${layer} config at ${filePath}: ${problem}. Fix it in a text editor.`
    );
  }

  return obj as unknown as MControlConfig;
}

/**
 * What is wrong with `paths`, without its values, or undefined. null counts as
 * not set.
 *
 * A wrong `toolsRoots` must not get past this: a string is iterable, so code
 * that expects a list would take "/ab" for the roots "/", "a" and "b".
 */
function findPathsProblem(paths: unknown): string | undefined {
  if (paths === undefined || paths === null) return undefined;
  if (typeof paths !== 'object' || Array.isArray(paths)) {
    return `paths must be an object, but it is ${describeType(paths)}`;
  }

  const roots = (paths as Record<string, unknown>)['toolsRoots'];
  if (roots === undefined || roots === null) return undefined;

  const rule = 'paths.toolsRoots must be an array of strings';
  if (!Array.isArray(roots)) return `${rule}, but it is ${describeType(roots)}`;
  const wrong = roots.findIndex((root) => typeof root !== 'string');
  return wrong === -1
    ? undefined
    : `${rule}, but entry ${wrong + 1} is ${describeType(roots[wrong])}`;
}

/**
 * What is wrong with `runtimes` itself, without its value, or undefined. null
 * counts as not set. The entries are checked by the runner, which needs only one
 * of them.
 *
 * This must run on each layer: merging spreads the section, and "py" would
 * become { "0": "p", "1": "y" }, which nothing can tell from a real one.
 */
function findRuntimesProblem(runtimes: unknown): string | undefined {
  if (runtimes === undefined || runtimes === null) return undefined;
  return typeof runtimes !== 'object' || Array.isArray(runtimes)
    ? `runtimes must be an object, but it is ${describeType(runtimes)}`
    : undefined;
}

/** Deep merge: project values override global, undefined project values fall back to global. */
function mergeConfigs(
  global: MControlConfig,
  project: MControlConfig
): MControlConfig {
  const timeouts = mergeTimeouts(global.timeouts, project.timeouts);
  return {
    configVersion: CONFIG_VERSION,
    tools: {
      ...global.tools,
      // Spread project tools — each tool section is merged at the key level
      ...Object.fromEntries(
        Object.entries(project.tools ?? {}).map(([key, projectValue]) => {
          const globalValue = global.tools?.[key];
          return [
            key,
            typeof projectValue === 'object' && typeof globalValue === 'object'
              ? { ...globalValue, ...projectValue }
              : projectValue,
          ];
        })
      ),
    },
    // Project paths win wholesale when present: toolsRoots is an ordered list,
    // mixing layers would be surprising. Runtimes are merged per runtime.
    ...((project.paths ?? global.paths)
      ? { paths: project.paths ?? global.paths }
      : {}),
    ...((project.runtimes ?? global.runtimes)
      ? { runtimes: { ...global.runtimes, ...project.runtimes } }
      : {}),
    ...(timeouts ? { timeouts } : {}),
  };
}

/**
 * Merge run budgets per key. Nothing validates this section when it is loaded,
 * so either layer, and any value in it, can also be null or of a wrong type,
 * such as 0 or "". A project value that resolveTimeoutMs would skip must not
 * hide the user's.
 */
function mergeTimeouts(
  global: MControlConfig['timeouts'],
  project: MControlConfig['timeouts']
): MControlConfig['timeouts'] {
  if (!global || !project) return project || global;
  return {
    default: isUsableTimeout(project.default)
      ? project.default
      : global.default,
    tools: {
      ...global.tools,
      ...Object.fromEntries(
        Object.entries(project.tools ?? {}).filter(([, value]) =>
          isUsableTimeout(value)
        )
      ),
    },
  };
}
