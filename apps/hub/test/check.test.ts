import { afterEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { ROUTES } from '@m-control/contracts';
import type { Devices } from '../src/app/devices';
import { health } from '../src/app/health';
import { EventStream } from '../src/app/stream';
import { checkHub } from '../src/check';
import { layoutsWith } from './layouts';

/** What the installer tries before it switches to a version (`--check`). */

const handlers = (devices: Devices) => ({
  health,
  signIn: ({ code }: { code: string }) => devices.signIn(code),
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('checkHub', () => {
  it('is content with a hub whose health answers', async () => {
    await expect(checkHub(ROUTES, handlers)).resolves.toBeUndefined();
  });

  it('is not content with a layout of the store that cannot be made', async () => {
    await expect(
      checkHub(ROUTES, handlers, layoutsWith('fails'))
    ).rejects.toThrow('nowhere');
    await expect(
      checkHub(ROUTES, handlers, layoutsWith('breaks'))
    ).rejects.toThrow('place');
  });

  it('passes on the fault of a health that fails', async () => {
    const broken = () => {
      throw new Error('it has no legs');
    };
    await expect(
      checkHub(ROUTES, (devices) => ({ ...handlers(devices), health: broken }))
    ).rejects.toThrow('it has no legs');
  });

  it('is not content with an answer that the contract does not have', async () => {
    const odd = () => ({ status: 'fine' }) as never;
    await expect(
      checkHub(ROUTES, (devices) => ({ ...handlers(devices), health: odd }))
    ).rejects.toThrow();
  });

  it('is not content with a health that is not there', async () => {
    // Asked with GET, it is no such route, and whoever is not signed in hears nothing of that.
    const routes = {
      health: { ...ROUTES.health, method: 'POST', body: z.object({}) },
    } as const;
    await expect(checkHub(routes, () => ({ health }))).rejects.toThrow('401');
  });

  it('is not content with a health that needs a credential', async () => {
    const routes = {
      ...ROUTES,
      health: { ...ROUTES.health, scope: 'admin' as const },
    };
    await expect(checkHub(routes, handlers)).rejects.toThrow('401');
  });

  it('is not content with a route that does not say what it needs', async () => {
    const routes = {
      ...ROUTES,
      signIn: { ...ROUTES.signIn, scope: undefined as never },
    };
    await expect(checkHub(routes, handlers)).rejects.toThrow('signIn');
  });

  it('is not content with a stream that says nothing, or that fails', async () => {
    const open = vi.spyOn(EventStream.prototype, 'open');
    open.mockReturnValue(() => undefined);
    await expect(checkHub(ROUTES, handlers)).rejects.toThrow('The stream');
    open.mockImplementation(() => {
      throw new Error('it has no water');
    });
    await expect(checkHub(ROUTES, handlers)).rejects.toThrow('no water');
  });
});
