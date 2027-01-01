import { type Page, expect } from '@playwright/test';
import { noAgents, test } from './page.ts';

const tiles = (page: Page) => page.locator('mc-board mc-tile');

test('the board fills and empties while the page stays open', async ({
  board,
  demo,
}) => {
  const lane = board.getByRole('complementary');
  await expect(lane).toContainText('No sessions');

  await demo.show({ scene: 'day' });
  await expect(noAgents(board)).toBeHidden();
  await expect(tiles(board)).toHaveCount(8);
  await expect(lane).not.toContainText('No sessions');

  await demo.show({ scene: 'empty' });
  await expect(noAgents(board)).toBeVisible();
  await expect(lane).toContainText('No sessions');
});

test('a session that begins to wait says so on its tile', async ({
  board,
  demo,
}) => {
  await demo.show({ scene: 'day', frame: 1 });
  // What somebody reads there, and not what its label says to a screen reader.
  const status = tiles(board)
    .filter({ hasText: 'Offline queue for uploads' })
    .locator('.tile-status');
  await expect(status).toHaveText('Working');

  await demo.show({ scene: 'day', frame: 2 });
  await expect(status).toHaveText(/^(Needs an answer|Question)$/);
});

test('by finger alone: another brightness, and back to a board that went on', async ({
  board,
  demo,
}) => {
  const root = board.locator('html');
  await expect(root).not.toHaveAttribute('data-mode');
  await board.getByRole('link', { name: 'Settings' }).tap();
  await board.getByRole('link', { name: 'Appearance' }).tap();
  await board.getByRole('radio', { name: 'Light' }).tap();
  await expect(root).toHaveAttribute('data-mode', 'light');

  await demo.show({ scene: 'day' });
  await board.getByRole('link', { name: 'Close' }).tap();
  await expect(tiles(board)).toHaveCount(8);
  await expect(noAgents(board)).toBeHidden();
  await expect(root).toHaveAttribute('data-mode', 'light');
});
