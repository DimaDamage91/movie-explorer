import { expect, test } from '@playwright/test';

test('user can load more movies without losing the current list or scroll position', async ({
  page,
}) => {
  await page.goto('/');

  const movieCards = page.locator('main li');

  await expect(movieCards).toHaveCount(20);
  await expect(page.getByText('Showing page 1 of 2')).toBeVisible();

  const loadMore = page.getByRole('button', { name: 'Load more' });
  await loadMore.scrollIntoViewIfNeeded();
  const scrollBefore = await page.evaluate(() => window.scrollY);

  await loadMore.click();

  await expect(page.getByRole('heading', { level: 3, name: 'Dune: Part Two' })).toBeVisible();
  await expect(movieCards).toHaveCount(23);
  await expect(page.getByText('Showing page 2 of 2')).toBeVisible();
  await expect(loadMore).toHaveCount(0);
  await expect(
    page.getByRole('heading', { level: 3, name: 'The Shawshank Redemption' }),
  ).toBeVisible();
  expect(Math.abs((await page.evaluate(() => window.scrollY)) - scrollBefore)).toBeLessThanOrEqual(
    5,
  );
});
