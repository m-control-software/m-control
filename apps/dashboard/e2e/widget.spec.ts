import { expect, test } from '@playwright/test';

test('W2 a widget is chosen by the data and loaded when it is shown', async ({
  page,
}) => {
  const scripts: string[] = [];
  page.on('request', (r) => r.url().endsWith('.js') && scripts.push(r.url()));
  await page.goto('/');
  await page.waitForSelector('.tile');
  const before = scripts.length;

  await page.goto('/?widget=note&settings={"text":"buy milk"}');
  await expect(page.getByText('Note: buy milk')).toBeVisible();
  expect(scripts.length).toBeGreaterThan(before * 2);

  await page.goto('/?widget=tally&settings={"start":4}');
  await page.getByRole('button', { name: 'Tally: 4' }).click();
  await expect(page.getByText('Tally: 5')).toBeVisible();

  await page.goto('/?widget=nonsense');
  await expect(page.getByText('No widget "nonsense".')).toBeVisible();
});
