import { expect, test } from '@playwright/test';

test('user can open movie details and go back to the list', async ({ page }) => {
  await page.goto('/');

  await page.getByRole('button', { name: 'View details for The Dark Knight' }).click();

  await expect(page.getByRole('heading', { level: 2, name: 'The Dark Knight' })).toBeVisible();
  await expect(page.getByText('Movie details')).toBeVisible();
  await expect(page.getByText('2008')).toBeVisible();
  await expect(page.getByText('8.5/10')).toBeVisible();
  await expect(page.getByText(/Batman raises the stakes/)).toBeVisible();
  await expect(page.getByRole('img', { name: 'The Dark Knight poster' })).toBeVisible();
  await expect(page.getByText('Director')).toBeVisible();
  await expect(page.getByText('Christopher Nolan')).toBeVisible();
  await expect(page.getByRole('list', { name: 'Cast' })).toBeVisible();
  await expect(page.getByText('Christian Bale')).toBeVisible();
  await expect(page.getByText('Heath Ledger')).toBeVisible();
  await expect(page.getByText('Country')).toBeVisible();
  await expect(page.getByText('United States of America, United Kingdom')).toBeVisible();
  await expect(page.getByLabel('Choose trailer')).toBeVisible();
  await expect(page.getByTitle('Trailer: Official Trailer')).toBeVisible();
  await expect(page.getByRole('heading', { level: 2, name: 'Movies' })).toHaveCount(0);

  await page.getByRole('button', { name: 'Back to movies' }).click();

  await expect(page.getByRole('heading', { level: 2, name: 'Movies' })).toBeVisible();
  await expect(page.getByRole('heading', { level: 3, name: 'The Dark Knight' })).toBeVisible();
});

test('user sees a trailer fallback when a movie has no trailer', async ({ page }) => {
  await page.goto('/');

  await page.getByRole('button', { name: 'View details for The Shawshank Redemption' }).click();

  await expect(
    page.getByRole('heading', { level: 2, name: 'The Shawshank Redemption' }),
  ).toBeVisible();
  await expect(page.getByText('Trailer not available.')).toBeVisible();
  await expect(page.getByText('Country')).toBeVisible();
  await expect(page.getByText('United States of America')).toBeVisible();
});

test('user sees an error when movie details cannot be loaded and can retry', async ({ page }) => {
  await page.goto('/');

  await page.route('**/api/movies/155', async (route) => {
    await route.fulfill({
      status: 500,
      contentType: 'application/json',
      body: JSON.stringify({ error: 'Failed to load movie details' }),
    });
  });

  await page.getByRole('button', { name: 'View details for The Dark Knight' }).click();

  await expect(page.getByText('Could not load movie details')).toBeVisible();
  await expect(page.getByRole('alert')).toBeVisible();

  await page.unroute('**/api/movies/155');
  await page.getByRole('button', { name: 'Try again' }).click();

  await expect(page.getByRole('heading', { level: 2, name: 'The Dark Knight' })).toBeVisible();
  await expect(page.getByText(/Batman raises the stakes/)).toBeVisible();
});
