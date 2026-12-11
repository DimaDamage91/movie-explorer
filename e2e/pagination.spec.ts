import { expect, test } from '@playwright/test';

test('user can move between movie pages', async ({ page }) => {
  await page.goto('/');

  const movieCards = page.locator('main li');

  await expect(movieCards).toHaveCount(20);
  await expect(page.getByText('Page 1 of 2')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Previous page' })).toBeDisabled();

  await page.getByRole('button', { name: 'Next page' }).click();

  await expect(page.getByRole('heading', { level: 3, name: 'Dune: Part Two' })).toBeVisible();
  await expect(movieCards).toHaveCount(3);
  await expect(page.getByText('Page 2 of 2')).toBeVisible();

  await page.getByRole('button', { name: 'Previous page' }).click();

  await expect(
    page.getByRole('heading', { level: 3, name: 'The Shawshank Redemption' }),
  ).toBeVisible();
  await expect(page.getByText('Page 1 of 2')).toBeVisible();
});
