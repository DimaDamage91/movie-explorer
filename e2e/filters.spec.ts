import { expect, test } from '@playwright/test';

test('user can combine filters and clear them', async ({ page }) => {
  await page.goto('/');

  const movieCards = page.locator('main li');
  await expect(movieCards).toHaveCount(20);

  await page.getByLabel('Year').selectOption('2008');
  await expect(movieCards).toHaveCount(1);
  await expect(page.getByRole('heading', { level: 3, name: 'The Dark Knight' })).toBeVisible();

  await page.getByLabel('Genre').selectOption('Action');
  await page.getByLabel('Rating').selectOption('8');
  await expect(movieCards).toHaveCount(1);
  await expect(page.getByText('1 movie')).toBeVisible();

  await page.getByRole('button', { name: 'Clear Filters' }).click();
  await expect(movieCards).toHaveCount(20);
  await expect(page.getByLabel('Year')).toHaveValue('all');
  await expect(page.getByLabel('Genre')).toHaveValue('all');
  await expect(page.getByLabel('Rating')).toHaveValue('all');
  await expect(page.getByLabel('Sort by')).toHaveValue('popularity');
});

test('search, filters and sorting work together', async ({ page }) => {
  await page.goto('/');

  const movieCards = page.locator('main li');
  await expect(movieCards).toHaveCount(20);

  await page.getByLabel('Search by title').fill('dark');
  await expect(movieCards).toHaveCount(1);

  await page.getByLabel('Year').selectOption('2008');
  await expect(movieCards).toHaveCount(1);

  await page.getByLabel('Sort by').selectOption('title');
  await expect(movieCards).toHaveCount(1);
  await expect(page.getByLabel('Search by title')).toHaveValue('dark');
  await expect(page.getByLabel('Year')).toHaveValue('2008');

  // The Dark Knight is rated 8.5, so the 9.0+ filter hides it.
  await page.getByLabel('Rating').selectOption('9');
  await expect(page.getByText('No movies match your filters')).toBeVisible();
  await expect(movieCards).toHaveCount(0);

  // Clearing filters keeps the live search untouched.
  await page.getByRole('button', { name: 'Clear Filters' }).click();
  await expect(movieCards).toHaveCount(1);
  await expect(page.getByLabel('Search by title')).toHaveValue('dark');
});

test('user can sort the movie list', async ({ page }) => {
  await page.goto('/');

  const firstCardTitle = page.locator('main li').first().getByRole('heading', { level: 3 });
  await expect(page.locator('main li')).toHaveCount(20);

  await page.getByLabel('Sort by').selectOption('title');
  await expect(firstCardTitle).toHaveText('Alien');

  await page.getByLabel('Sort by').selectOption('releaseDate');
  await expect(firstCardTitle).toHaveText('Everything Everywhere All at Once');

  await page.getByLabel('Sort by').selectOption('rating');
  await expect(firstCardTitle).toHaveText('The Shawshank Redemption');

  await page.getByLabel('Sort by').selectOption('popularity');
  await expect(firstCardTitle).toHaveText('The Shawshank Redemption');
});
