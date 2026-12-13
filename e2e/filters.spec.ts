import { expect, test } from '@playwright/test';

test('user can combine filters and clear them', async ({ page }) => {
  await page.goto('/');

  const movieCards = page.locator('main li');
  await expect(movieCards).toHaveCount(20);

  // The year filter lists the actual catalog years, newest first, and is wide
  // enough to scroll instead of only showing the current page.
  const yearOptions = page.getByLabel('Year').locator('option');
  await expect(yearOptions.first()).toHaveText('All years');
  await expect(yearOptions.nth(1)).toHaveText('2024');
  expect(await yearOptions.count()).toBeGreaterThan(10);

  await page.getByLabel('Year').selectOption('2008');
  await expect(movieCards).toHaveCount(1);
  await expect(page.getByRole('heading', { level: 3, name: 'The Dark Knight' })).toBeVisible();

  await page.getByLabel('Genre').selectOption('Action');
  await page.getByLabel('Rating').selectOption('5');
  await page.getByLabel('Country').selectOption('United States of America');
  await expect(movieCards).toHaveCount(1);
  await expect(page.getByText('1 movie')).toBeVisible();

  await page.getByRole('button', { name: 'Clear Filters' }).click();
  await expect(movieCards).toHaveCount(20);
  await expect(page.getByLabel('Year')).toHaveValue('all');
  await expect(page.getByLabel('Genre')).toHaveValue('all');
  await expect(page.getByLabel('Country')).toHaveValue('all');
  await expect(page.getByLabel('Rating')).toHaveValue('all');
  await expect(page.getByLabel('Sort by')).toHaveValue('rating');
});

test('user can filter movies by production country', async ({ page }) => {
  await page.goto('/');

  const movieCards = page.locator('main li');
  await expect(movieCards).toHaveCount(20);

  await page.getByLabel('Country').selectOption('Japan');
  await expect(movieCards).toHaveCount(1);
  await expect(page.getByRole('heading', { level: 3, name: 'Spirited Away' })).toBeVisible();

  await page.getByLabel('Country').selectOption('South Korea');
  await expect(movieCards).toHaveCount(1);
  await expect(page.getByRole('heading', { level: 3, name: 'Parasite' })).toBeVisible();

  await page.getByLabel('Country').selectOption('all');
  await expect(movieCards).toHaveCount(20);
});

test('every rating threshold is available and does not hide popular movies', async ({ page }) => {
  await page.goto('/');

  const movieCards = page.locator('main li');
  await expect(movieCards).toHaveCount(20);

  // Fixture movies are all rated 7.0 or higher, so every threshold matches them.
  for (const value of ['5', '4', '3', '2', '1']) {
    await page.getByLabel('Rating').selectOption(value);
    await expect(movieCards).toHaveCount(20);
  }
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

  // The Dark Knight is from 2008, so the 1999 year cannot match it.
  await page.getByLabel('Year').selectOption('1999');
  await expect(page.getByText('No movies match your filters')).toBeVisible();
  await expect(movieCards).toHaveCount(0);

  // Clearing filters keeps the live search untouched.
  await page.getByRole('button', { name: 'Clear Filters' }).click();
  await expect(movieCards).toHaveCount(1);
  await expect(page.getByLabel('Search by title')).toHaveValue('dark');
});

test('user can sort the movie list without a popularity option', async ({ page }) => {
  await page.goto('/');

  const firstCardTitle = page.locator('main li').first().getByRole('heading', { level: 3 });
  const sortSelect = page.getByLabel('Sort by');
  await expect(page.locator('main li')).toHaveCount(20);

  // Rating is the default sort once popularity is no longer offered.
  await expect(sortSelect).toHaveValue('rating');
  await expect(sortSelect.locator('option[value="popularity"]')).toHaveCount(0);

  await sortSelect.selectOption('title');
  await expect(firstCardTitle).toHaveText('Alien');

  await sortSelect.selectOption('releaseDate');
  await expect(firstCardTitle).toHaveText('Everything Everywhere All at Once');

  await sortSelect.selectOption('rating');
  await expect(firstCardTitle).toHaveText('The Shawshank Redemption');
});
