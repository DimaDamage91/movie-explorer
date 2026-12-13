import { expect, test } from '@playwright/test';

test('user can add and remove a movie from Watchlist and it persists after reload', async ({ page }) => {
  await page.goto('/');

  const matrixCard = page.locator('li').filter({ has: page.getByRole('heading', { name: 'The Matrix', level: 3 }) });
  await matrixCard.getByRole('button', { name: 'Add The Matrix to Watchlist' }).click();

  await expect(matrixCard.getByText('In Watchlist')).toBeVisible();
  await expect(matrixCard.getByRole('button', { name: 'Remove The Matrix from Watchlist' })).toBeVisible();

  await page.getByRole('button', { name: /Watchlist \(\d+\)/ }).click();
  await expect(page.getByRole('heading', { level: 2, name: 'Watchlist' })).toBeVisible();
  await expect(page.getByRole('heading', { level: 3, name: 'The Matrix' })).toBeVisible();
  await expect(page.getByText('Science Fiction')).toBeVisible();
  await expect(page.getByText('2h 16m')).toBeVisible();

  await page.reload();

  await page.getByRole('button', { name: /Watchlist \(\d+\)/ }).click();
  await expect(page.getByRole('heading', { level: 3, name: 'The Matrix' })).toBeVisible();
  await expect(page.getByText('In Watchlist').first()).toBeVisible();

  await page
    .locator('li')
    .filter({ has: page.getByRole('heading', { name: 'The Matrix', level: 3 }) })
    .getByRole('button', { name: 'Remove The Matrix from Watchlist' })
    .click();

  await expect(page.getByText('Your Watchlist is empty')).toBeVisible();
  await expect(page.getByRole('heading', { level: 3, name: 'The Matrix' })).toHaveCount(0);
});
