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

test('plain Series search still uses the TV search catalog', async ({ page }) => {
  await page.goto('/');

  await page.getByRole('button', { name: 'Filters', exact: true }).click();
  await page.getByLabel('Content type').selectOption('series');
  await expect(page.getByRole('heading', { level: 2, name: 'Series' })).toBeVisible();

  const seriesSearch = page.waitForRequest((request) => {
    const url = new URL(request.url());
    if (url.pathname !== '/api/movies') return false;
    return (
      url.searchParams.get('category') === 'series' &&
      url.searchParams.get('search') === 'crown' &&
      !url.searchParams.has('page')
    );
  });

  await page.getByLabel('Search by title').fill('crown');
  await seriesSearch;

  await expect(page.locator('main li')).toHaveCount(1);
  await expect(page.getByRole('heading', { level: 3, name: 'The Crown' })).toBeVisible();
  await expect(page.getByRole('heading', { level: 3, name: 'The Godfather' })).toHaveCount(0);
});

test('plain Animation search uses Discover with the Animation genre', async ({ page }) => {
  await page.goto('/');

  await page.getByRole('button', { name: 'Filters', exact: true }).click();
  await page.getByLabel('Content type').selectOption('animation');
  await expect(page.getByRole('heading', { level: 2, name: 'Animation' })).toBeVisible();
  await expect(page.locator('main li')).toHaveCount(3);

  const requestPromise = page.waitForRequest((request) => {
    const url = new URL(request.url());
    if (url.pathname !== '/api/movies') return false;

    const params = url.searchParams;
    return (
      params.get('category') === 'animation' &&
      params.get('search') === 'balloon' &&
      !params.has('genre') &&
      !params.has('yearFrom') &&
      !params.has('yearTo') &&
      !params.has('country') &&
      !params.has('minRating') &&
      !params.has('maxRating')
    );
  });

  // "balloon" appears in Up's overview, not its title: the fixture's Discover
  // route can match it, while a plain /search/movie title query cannot.
  await page.getByLabel('Search by title').fill('balloon');
  await requestPromise;

  await expect(page.locator('main li')).toHaveCount(1);
  await expect(page.getByRole('heading', { level: 3, name: 'Up' })).toBeVisible();
});
