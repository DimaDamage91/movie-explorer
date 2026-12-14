import { expect, test } from '@playwright/test';

test('user can combine filters and clear them', async ({ page }) => {
  await page.goto('/');

  const movieCards = page.locator('main li');
  await expect(movieCards).toHaveCount(20);

  // The country filter lists every country from TMDB, not just the page.
  const countryOptions = page.getByLabel('Country').locator('option');
  expect(await countryOptions.count()).toBeGreaterThan(10);

  await page.getByLabel('From year').fill('2008');
  await page.getByLabel('To year').fill('2008');
  await expect(movieCards).toHaveCount(1);
  await expect(page.getByRole('heading', { level: 3, name: 'The Dark Knight' })).toBeVisible();

  await page.getByLabel('Genre').selectOption('Action');
  await page.getByLabel('Minimum rating').fill('5');
  await page.getByLabel('Country').selectOption('United States of America');
  await expect(movieCards).toHaveCount(1);
  await expect(page.getByText('1 movie')).toBeVisible();

  await page.getByRole('button', { name: 'Clear Filters' }).click();
  await expect(movieCards).toHaveCount(20);
  await expect(page.getByLabel('From year')).toHaveValue('');
  await expect(page.getByLabel('To year')).toHaveValue('');
  await expect(page.getByLabel('Genre')).toHaveValue('all');
  await expect(page.getByLabel('Country')).toHaveValue('all');
  await expect(page.getByLabel('Minimum rating')).toHaveValue('0');
  await expect(page.getByLabel('Maximum rating')).toHaveValue('10');
  await expect(page.getByLabel('Sort by')).toHaveValue('rating');
});

test('user can filter movies by production country and search the country list', async ({
  page,
}) => {
  await page.goto('/');

  const movieCards = page.locator('main li');
  await expect(movieCards).toHaveCount(20);

  await page.getByLabel('Search countries').fill('japan');
  await page.getByLabel('Country').selectOption('Japan');
  await expect(movieCards).toHaveCount(1);
  await expect(page.getByRole('heading', { level: 3, name: 'Spirited Away' })).toBeVisible();

  await page.getByLabel('Search countries').fill('south');
  await page.getByLabel('Country').selectOption('South Korea');
  await expect(movieCards).toHaveCount(1);
  await expect(page.getByRole('heading', { level: 3, name: 'Parasite' })).toBeVisible();

  await page.getByLabel('Search countries').fill('');
  await page.getByLabel('Country').selectOption('all');
  await expect(movieCards).toHaveCount(20);
});

test('user can filter an inclusive rating range, including decimals and one value', async ({
  page,
}) => {
  await page.goto('/');

  const movieCards = page.locator('main li');
  await expect(movieCards).toHaveCount(20);

  await page.getByLabel('Minimum rating').fill('8.1');
  await page.getByLabel('Maximum rating').fill('8.2');
  await expect(page.getByLabel('Minimum rating')).toHaveValue('8.1');
  await expect(page.getByLabel('Maximum rating')).toHaveValue('8.2');
  // The first page has four movies rated 8.1 or 8.2.
  await expect(movieCards).toHaveCount(4);

  // Identical boundaries keep movies with exactly that rating.
  await page.getByLabel('Minimum rating').fill('8.0');
  await page.getByLabel('Maximum rating').fill('8.0');
  await expect(movieCards).toHaveCount(1);
  await expect(page.getByRole('heading', { level: 3, name: 'Toy Story' })).toBeVisible();

  await page.getByLabel('Minimum rating').fill('0');
  await page.getByLabel('Maximum rating').fill('10');
  await expect(movieCards).toHaveCount(20);
});

test('search, filters and sorting work together', async ({ page }) => {
  await page.goto('/');

  const movieCards = page.locator('main li');
  await expect(movieCards).toHaveCount(20);

  await page.getByLabel('Search by title').fill('dark');
  await expect(movieCards).toHaveCount(1);

  await page.getByLabel('From year').fill('2008');
  await page.getByLabel('To year').fill('2008');
  await expect(movieCards).toHaveCount(1);

  await page.getByLabel('Sort by').selectOption('title');
  await expect(movieCards).toHaveCount(1);
  await expect(page.getByLabel('Search by title')).toHaveValue('dark');
  await expect(page.getByLabel('From year')).toHaveValue('2008');
  await expect(page.getByLabel('To year')).toHaveValue('2008');

  // The Dark Knight is from 2008, so a 1999-only range cannot match it.
  await page.getByLabel('From year').fill('1999');
  await page.getByLabel('To year').fill('1999');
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
