import { expect, test } from '@playwright/test';

test('user can search movies by title while typing', async ({ page }) => {
  await page.goto('/');

  const movieCards = page.locator('main li');
  const searchInput = page.getByLabel('Search by title');

  await expect(movieCards).toHaveCount(20);

  await searchInput.fill('godfather');

  await expect(movieCards).toHaveCount(1);
  await expect(page.getByRole('heading', { level: 3, name: 'The Godfather' })).toBeVisible();

  await searchInput.fill('');

  await expect(movieCards).toHaveCount(20);

  await searchInput.fill('no such movie');

  await expect(page.getByText(/No results for/)).toBeVisible();
  await expect(movieCards).toHaveCount(0);
});
