import { describe, expect, it } from 'vitest';
import { type PolicySource, policyIn } from '../src/claude-policy';

/** What is seen of a policy. Where it is looked for: claude-node.int.test.ts. */

const at = (
  place: PolicySource['place'],
  text: string | null | Error
): PolicySource => ({
  place,
  read: async () => {
    if (text instanceof Error) throw text;
    return text;
  },
});
const seenIn = async (text: string) =>
  (await policyIn([at('computer', text)])).seen?.setting ?? null;

describe('a policy that may block the hooks of a user', () => {
  it.each([
    ['{"allowManagedHooksOnly":true}', 'allowManagedHooksOnly'],
    ['{ "disableAllHooks" : true }', 'disableAllHooks'],
    [
      '{"strictPluginOnlyCustomization": true}',
      'strictPluginOnlyCustomization',
    ],
    [
      '{"strictPluginOnlyCustomization":["skills",\n "hooks"]}',
      'strictPluginOnlyCustomization',
    ],
    // As reg.exe prints it, and as the copy of the server's policy may wrap it.
    [
      '\r\n    Settings    REG_SZ    {"allowManagedHooksOnly": true}\r\n',
      'allowManagedHooksOnly',
    ],
    [
      '{"settings":{"x":1,"allowManagedHooksOnly":true}}',
      'allowManagedHooksOnly',
    ],
  ])('is seen in %s', async (text, setting) =>
    expect(await seenIn(text)).toBe(setting)
  );

  it.each([
    '',
    '{}',
    '{"allowManagedHooksOnly":false}',
    '{"disableAllHooks":"true"}',
    '{"allowManagedMcpServersOnly":true}',
    '{"strictPluginOnlyCustomization":["skills"],"x":["hooks"]}',
    '{"strictPluginOnlyCustomization":false}',
  ])('is not seen in %s', async (text) =>
    expect(await seenIn(text)).toBeNull()
  );

  it('is said with its place, and the first one counts', async () => {
    const policy = await policyIn([
      at('server', null),
      at('computer', '{"disableAllHooks":true}'),
      at('registry', '{"allowManagedHooksOnly":true}'),
    ]);
    expect(policy).toEqual({
      seen: { setting: 'disableAllHooks', place: 'computer' },
      isUnread: false,
    });
  });

  it('says that a place could not be read, and looks at the others', async () => {
    const unread = at('server', new Error('/home/you: denied'));
    expect(await policyIn([unread, at('registry', '{}')])).toEqual({
      seen: null,
      isUnread: true,
    });
    const seen = { setting: 'disableAllHooks', place: 'registry' };
    expect(
      await policyIn([unread, at('registry', '{"disableAllHooks":true}')])
    ).toEqual({ seen, isUnread: true });
  });

  it('is not seen where nothing is', async () =>
    expect(await policyIn([])).toEqual({ seen: null, isUnread: false }));
});
