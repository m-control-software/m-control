import * as fs from 'fs';
import * as path from 'path';
import { ToolManifest, MANIFEST_VERSION } from './types';
import { ManifestError } from './errors';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface DiscoveredTool {
  manifest: ToolManifest;
  /** Absolute path to the directory containing manifest.json */
  dir: string;
  /** Absolute path to the entry point (manifest.entry resolved from dir) */
  entryPath: string;
}

export interface DiscoveryResult {
  tools: DiscoveredTool[];
  /**
   * What was skipped, and why: manifests that failed to load/validate, duplicate
   * ids, and roots that are no directory. Non-fatal, logged as warnings.
   */
  errors: Array<{ file: string; error: string }>;
}

// ---------------------------------------------------------------------------
// Discovery
// ---------------------------------------------------------------------------

/**
 * Scan one or more tools root directories recursively for manifest.json files.
 * The search stops at the first manifest.json on each path: a tool's own
 * subdirectories are never scanned.
 *
 * Structure expected:
 *   <toolsRoot>/<category>/<tool-id>/manifest.json
 *
 * Multiple roots: earlier roots win on tool id collisions — the duplicate
 * is skipped and reported in result.errors.
 *
 * Bad manifests, duplicates and roots that are not a directory are collected in
 * result.errors: one of them never hides the other tools. Missing roots are
 * treated as empty.
 */
export function discoverTools(toolsRoot: string | string[]): DiscoveryResult {
  const roots = Array.isArray(toolsRoot) ? toolsRoot : [toolsRoot];

  const tools: DiscoveredTool[] = [];
  const errors: DiscoveryResult['errors'] = [];
  const seen = new Map<string, string>(); // tool id -> manifest path

  for (const root of roots) {
    if (!fs.existsSync(root)) {
      // Not an error if a root doesn't exist yet — treat as empty
      continue;
    }

    if (!fs.statSync(root).isDirectory()) {
      errors.push({
        file: root,
        error:
          'this tools root is not a directory — correct it in paths.toolsRoots ' +
          'of the config, or in M_CONTROL_TOOLS_ROOT',
      });
      continue;
    }

    for (const file of findManifests(root)) {
      try {
        const discovered = loadManifest(file);
        const existing = seen.get(discovered.manifest.id);
        if (existing) {
          errors.push({
            file,
            error: `duplicate tool id "${discovered.manifest.id}" — already defined by ${existing}`,
          });
          continue;
        }
        seen.set(discovered.manifest.id, file);
        tools.push(discovered);
      } catch (err) {
        errors.push({
          file,
          error: err instanceof Error ? err.message : String(err),
        });
      }
    }
  }

  // Stable sort by id — deterministic output for `mctl list`
  tools.sort((a, b) => a.manifest.id.localeCompare(b.manifest.id));

  return { tools, errors };
}

/**
 * Load and validate a single manifest file.
 * Throws ManifestError if the file is invalid.
 */
export function loadManifest(manifestPath: string): DiscoveredTool {
  let raw: string;
  try {
    raw = fs.readFileSync(manifestPath, 'utf-8');
  } catch (err) {
    throw new ManifestError(
      `Cannot read manifest at ${manifestPath}: ${err instanceof Error ? err.message : String(err)}`
    );
  }

  let parsed: unknown;
  try {
    // Windows PowerShell 5.1 and some editors start the file with a BOM.
    parsed = JSON.parse(raw.replace(/^\uFEFF/, ''));
  } catch (err) {
    throw new ManifestError(
      `Invalid JSON in manifest ${manifestPath}: ${err instanceof Error ? err.message : String(err)}`
    );
  }

  const manifest = validateManifest(parsed, manifestPath);
  const dir = path.dirname(manifestPath);
  const entryPath = path.resolve(dir, manifest.entry);

  return { manifest, dir, entryPath };
}

// ---------------------------------------------------------------------------
// Internal helpers
// ---------------------------------------------------------------------------

/**
 * Recursively find tool manifests under dir. A directory holding a
 * manifest.json is a tool, and everything below it belongs to that tool:
 * discovery doesn't descend into it, so a tool may ship files that happen to
 * be called manifest.json (a browser extension's, a package's).
 */
function findManifests(dir: string): string[] {
  const own = path.join(dir, 'manifest.json');
  if (fs.existsSync(own) && fs.statSync(own).isFile()) {
    return [own];
  }

  const results: string[] = [];

  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);

    if (entry.isDirectory()) {
      results.push(...findManifests(fullPath));
    } else if (entry.isFile() && entry.name === 'manifest.json') {
      results.push(fullPath);
    }
  }

  return results;
}

/** Validate parsed JSON against ToolManifest shape. Returns typed manifest or throws. */
function validateManifest(raw: unknown, filePath: string): ToolManifest {
  const err = (msg: string): never => {
    throw new ManifestError(`Invalid manifest at ${filePath}: ${msg}`);
  };

  if (typeof raw !== 'object' || raw === null) {
    err('root must be a JSON object');
  }

  const obj = raw as Record<string, unknown>;

  // manifestVersion — checked first so we can give a clear version mismatch error
  if (obj['manifestVersion'] !== MANIFEST_VERSION) {
    err(
      `unsupported manifestVersion: ${String(obj['manifestVersion'])}. ` +
        `Expected ${MANIFEST_VERSION}. Update the tool or the orchestrator.`
    );
  }

  const required: Array<[keyof ToolManifest, string]> = [
    ['id', 'string'],
    ['version', 'string'],
    ['name', 'string'],
    ['description', 'string'],
    ['runtime', 'string'],
    ['entry', 'string'],
  ];

  for (const [field, type] of required) {
    if (typeof obj[field] !== type) {
      err(`field "${field}" must be a ${type}, got ${typeof obj[field]}`);
    }
  }

  const validRuntimes = ['node', 'python', 'dotnet', 'powershell'];
  if (!validRuntimes.includes(obj['runtime'] as string)) {
    err(
      `unknown runtime "${String(obj['runtime'])}". Valid: ${validRuntimes.join(', ')}`
    );
  }

  // id must be kebab-case
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(obj['id'] as string)) {
    err(`id "${String(obj['id'])}" must be kebab-case (e.g. "my-tool")`);
  }

  // Config key lists are dot-paths handed to extractToolConfig. A bare string
  // here would be iterated character by character instead of failing, so the
  // shape is checked rather than trusted.
  for (const field of ['requiredConfig', 'optionalConfig'] as const) {
    const value = obj[field];
    if (value === undefined) continue;
    if (!Array.isArray(value) || value.some((k) => typeof k !== 'string')) {
      err(`field "${field}" must be an array of dot-notation strings`);
    }
  }

  if (
    obj['tags'] !== undefined &&
    (!Array.isArray(obj['tags']) ||
      obj['tags'].some((t) => typeof t !== 'string'))
  ) {
    err(`field "tags" must be an array of strings`);
  }

  // A zero or negative budget would kill every run instantly, and a string
  // would be passed straight to setTimeout and coerced to 0. Fail at discovery
  // instead, where the manifest path is in the message.
  if (obj['timeoutMs'] !== undefined) {
    const t = obj['timeoutMs'];
    if (typeof t !== 'number' || !Number.isFinite(t) || t <= 0) {
      err(`field "timeoutMs" must be a positive number of milliseconds`);
    }
  }

  return obj as unknown as ToolManifest;
}
