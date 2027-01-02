// Whether a managed policy may keep Claude Code from running the hooks of a user. Where the policies are, and what
// they mean: https://code.claude.com/docs/en/managed-settings and https://code.claude.com/docs/en/hooks. Carried over
// from tools/agents/agent-status/lib/hook-policy.js, which has its own copy until B-213.
//
// A finding is no proof: which policy wins when there are several is not checked. Nor is it one when nothing is
// found: a policy of macOS, one that a program computes, and one of the server without a copy here cannot be seen.

/** Where one was seen. */
export type PolicyPlace = 'server' | 'computer' | 'registry';

const SETTINGS = [
  ['allowManagedHooksOnly', 'true'],
  ['disableAllHooks', 'true'],
  // `true`, or a list of what is locked.
  ['strictPluginOnlyCustomization', String.raw`(?:true|\[[^\]]*"hooks")`],
] as const;

export interface HookPolicy {
  /** null: none was seen. */
  readonly seen: {
    readonly setting: (typeof SETTINGS)[number][0];
    readonly place: PolicyPlace;
  } | null;
  /** A place that is there, or may be, could not be read. */
  readonly isUnread: boolean;
}

/** One place. `read` gives null when nothing is there, and throws when that is not known. */
export interface PolicySource {
  readonly place: PolicyPlace;
  read(): Promise<string | null>;
}

/** The first one that is seen. It passes on no text and no error: both can have a path. */
export async function policyIn(
  sources: readonly PolicySource[]
): Promise<HookPolicy> {
  let isUnread = false;
  for (const { place, read } of sources) {
    let text: string | null;
    try {
      text = await read();
    } catch {
      isUnread = true;
      continue;
    }
    const setting = settingIn(text ?? '');
    if (setting) return { seen: { setting, place }, isUnread };
  }
  return { seen: null, isUnread };
}

/** A pattern and no parser: how the copy of the server's policy wraps the settings is not documented. */
const settingIn = (text: string) =>
  SETTINGS.find(([name, value]) =>
    new RegExp(`"${name}"\\s*:\\s*${value}`).test(text)
  )?.[0];
