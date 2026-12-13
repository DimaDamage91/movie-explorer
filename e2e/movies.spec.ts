import { expect, test } from '@playwright/test';

test('user can browse the movie list', async ({ page }) => {
  await page.goto('/');

  await expect(page.getByRole('heading', { level: 1, name: 'Discover movies' })).toBeVisible();
  await expect(page.getByRole('heading', { level: 2, name: 'Movies' })).toBeVisible();

  const movieCards = page.locator('main li');
  await expect(movieCards).toHaveCount(20);

  await expect(page.getByRole('heading', { level: 3, name: 'The Shawshank Redemption' })).toBeVisible();
  await expect(page.locator('main').getByText('1994').first()).toBeVisible();
  await expect(page.getByRole('img', { name: 'The Shawshank Redemption poster' })).toBeVisible();
  await expect(page.getByText('No poster')).toBeVisible();

  // Cards show genres and runtime without opening the details page.
  const darkKnightCard = page
    .locator('li')
    .filter({ has: page.getByRole('heading', { level: 3, name: 'The Dark Knight' }) });
  await expect(darkKnightCard.getByText('Action · Crime · Drama')).toBeVisible();
  await expect(darkKnightCard.getByText('2h 32m')).toBeVisible();
  await expect(
    darkKnightCard.getByText('United States of America, United Kingdom'),
  ).toBeVisible();
});
