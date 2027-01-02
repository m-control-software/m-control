import { expect } from '@playwright/test';
import { test } from './page.js';

/** From a tile to what its session asks, and back; and a wait that comes while somebody reads. */

const tileOf = (title: string) => ({ hasText: title });

test('one tap shows what a session did and what it asks, and Esc leads back to its tile', async ({
  board,
  demo,
}) => {
  await demo.show({ scene: 'open-session' });
  const tile = board.locator('mc-tile', tileOf('Move the build to workspaces'));
  await tile.click();

  const view = board.getByRole('region', { name: 'gantry' });
  await expect(view.getByText('You asked: “')).toBeAttached();
  await expect(view.getByText(/^Edited package\.json, /)).toBeAttached();
  await expect(
    view.getByText(
      'The old lockfile is still used by the release script. Keep it?'
    )
  ).toBeInViewport();
  await expect(view.getByText('Keep it for now')).toBeInViewport();
  await expect(
    view.getByRole('heading', { name: 'Answer in the terminal' })
  ).toBeVisible();
  // The lane is beside it, and the board is out of reach.
  await expect(
    board.getByRole('button', { name: /^quillbase-editor, / })
  ).toBeVisible();
  await expect(tile).toBeHidden();

  // A demo says so, and nothing opens on this computer.
  for (const name of ['Show the terminal', 'Open the folder']) {
    await view.getByRole('button', { name }).click();
    await expect(view.getByText('A demo starts nothing.')).toBeInViewport();
  }

  await view.getByRole('radio', { name: 'Conversation' }).click();
  await expect(view.getByText('The conversation begins here.')).toBeAttached();
  await view.getByRole('button', { name: 'Whole window' }).click();
  await expect(view.getByRole('heading', { name: '6 need you' })).toBeVisible();

  await board.keyboard.press('Escape');
  await expect(view.getByRole('heading', { name: '6 need you' })).toBeHidden();
  await expect(view).toBeVisible();
  await board.keyboard.press('Escape');
  await expect(view).toBeHidden();
  await expect(tile).toBeFocused();

  // Loaded again while it is open: the board, and nobody asks for the conversation.
  await tile.click();
  await expect(view).toBeVisible();
  await board.reload();
  const asked: string[] = [];
  board.on('request', (request) => asked.push(request.url()));
  await expect(tile).toBeVisible();
  await expect(view).toBeHidden();
  // Longer than the page waits between two questions.
  await board.waitForTimeout(2500);
  expect(asked.filter((url) => url.includes('conversation'))).toEqual([]);
});

test('a wait that begins while a session fills the window is named at once', async ({
  board,
  demo,
}) => {
  await demo.show({ scene: 'open-session', frame: 2 });
  await board.locator('mc-tile', tileOf('Tables overflow the page')).click();
  const view = board.getByRole('region', {
    name: 'quillbase-document-renderer-service',
  });
  await view.getByRole('button', { name: 'Whole window' }).click();
  const newest = view.getByRole('button', { name: /^quillbase-editor, / });
  await expect(newest).toContainText('Newest');

  await demo.show({ scene: 'open-session', frame: 3 });
  const wait = view.getByRole('button', {
    name: /^larkspur-web \(Keyboard shortcuts\), Needs an answer/,
  });
  await expect(wait).toContainText('Newest', { timeout: 2000 });
  await expect(newest).toBeHidden();
  await expect(
    view.getByRole('button', { name: /^gantry \(Cache the downloads\), / })
  ).toContainText('Oldest');

  // One tap leads to it, in the same place.
  await wait.click();
  await expect(
    board
      .getByRole('region', { name: 'larkspur-web' })
      .getByText('m-control cannot read the conversation of this session.')
  ).toBeVisible();
});
