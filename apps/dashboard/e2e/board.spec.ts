import { expect } from '@playwright/test';
import { noAgents, test } from './page.ts';

test('the board fills and empties while the page stays open', async ({
  board,
  demo,
}) => {
  const lane = board.getByRole('complementary');
  await expect(lane).toContainText('No agents');

  await demo.show({ scene: 'day' });
  await expect(noAgents(board)).toBeHidden();
  await expect(board.locator('mc-board')).toHaveText(/\S/);
  await expect(lane).not.toContainText('No agents');

  await demo.show({ scene: 'empty' });
  await expect(noAgents(board)).toBeVisible();
  await expect(lane).toContainText('No agents');
});

test('by finger alone: another brightness, and back to a board that went on', async ({
  board,
  demo,
}) => {
  const root = board.locator('html');
  await expect(root).not.toHaveAttribute('data-mode');
  await board.getByRole('link', { name: 'Settings' }).tap();
  await board.getByRole('radio', { name: 'Light' }).tap();
  await expect(root).toHaveAttribute('data-mode', 'light');

  await demo.show({ scene: 'day' });
  await board.getByRole('link', { name: 'Close' }).tap();
  await expect(board.locator('mc-board')).toHaveText(/\S/);
  await expect(noAgents(board)).toBeHidden();
  await expect(root).toHaveAttribute('data-mode', 'light');
});
