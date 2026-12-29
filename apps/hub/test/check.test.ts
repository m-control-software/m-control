import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { ROUTES } from '@m-control/contracts';
import { health } from '../src/app/health';
import { checkHub } from '../src/check';

/** What the installer tries before it switches to a version (`--check`). */

describe('checkHub', () => {
  it('is content with a hub whose health answers', async () => {
    await expect(checkHub(ROUTES, { health })).resolves.toBeUndefined();
  });

  it('passes on the fault of a health that fails', async () => {
    const broken = () => {
      throw new Error('it has no legs');
    };
    await expect(checkHub(ROUTES, { health: broken })).rejects.toThrow(
      'it has no legs'
    );
  });

  it('is not content with an answer that the contract does not have', async () => {
    const odd = () => ({ status: 'fine' }) as never;
    await expect(checkHub(ROUTES, { health: odd })).rejects.toThrow();
  });

  it('is not content with a health that is not there', async () => {
    // Asked with GET, it is no such route, and that is no fault of a handler.
    const routes = {
      health: { ...ROUTES.health, method: 'POST', body: z.object({}) },
    } as const;
    await expect(checkHub(routes, { health })).rejects.toThrow('404');
  });

  it('is not content with a route that the hub may not serve', async () => {
    const routes = {
      ...ROUTES,
      health: { ...ROUTES.health, scope: 'admin' as const },
    };
    await expect(checkHub(routes, { health })).rejects.toThrow('admin');
  });
});
