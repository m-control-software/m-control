import type { AgentSession } from '@m-control/contracts';
import { claudeSays } from './claude-events';
import type { HookSays } from './hook-facts';

/** The list of each agent whose hooks are used: what an event of it says, or null. */
const LISTS: Partial<
  Record<
    AgentSession['agent'],
    (event: string, kind: string | null) => HookSays | null
  >
> = { claude: claudeSays };

/** null: no list has this event, so it changes nothing. */
export const saysOf = (
  agent: AgentSession['agent'],
  event: string,
  kind: string | null
): HookSays | null => LISTS[agent]?.(event, kind) ?? null;
