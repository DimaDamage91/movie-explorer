import { expect, test } from '@playwright/test';

test('the app loads with MovieNote branding and shows the movie list', async ({ page }) => {
  await page.goto('/');

  await expect(page).toHaveTitle('MovieNote');
  await expect(page.getByRole('button', { name: 'MovieNote' })).toBeVisible();
  await expect(page.getByRole('heading', { level: 1, name: 'Discover movies' })).toBeVisible();
  await expect(page.getByRole('heading', { level: 2, name: 'Movies' })).toBeVisible();
  await expect(page.getByRole('heading', { level: 3, name: 'The Shawshank Redemption' })).toBeVisible();
});
