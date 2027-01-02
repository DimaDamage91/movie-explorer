import { expect, test, type Page } from '@playwright/test';

type ExpectedParams = Record<string, string>;

async function waitForCatalogRequest(
  page: Page,
  expected: ExpectedParams,
  absent: string[] = [],
) {
  return page.waitForRequest((request) => {
    const url = new URL(request.url());
    if (url.pathname !== '/api/movies') return false;

    const params = url.searchParams;
    return (
      Object.entries(expected).every(([name, value]) => params.get(name) === value) &&
      absent.every((name) => !params.has(name))
    );
  });
}

async function openFilters(page: Page) {
  await page.getByRole('button', { name: 'Filters', exact: true }).click();
}

test('filter options come from metadata endpoints and clear resets them', async ({ page }) => {
  const countriesPromise = page.waitForResponse((response) =>
    response.url().includes('/api/movies/countries'),
  );
  const genresPromise = page.waitForResponse((response) =>
    response.url().includes('/api/movies/genres'),
  );
  const yearsPromise = page.waitForResponse((response) =>
    response.url().includes('/api/movies/years'),
  );

  await page.goto('/');
  await openFilters(page);

  // Every dropdown uses the same inset arrow: 6px from the right edge.
  const dropdownStyles = await page.locator('select').evaluateAll((selects) =>
    selects.map((select) => ({
      image: getComputedStyle(select).backgroundImage,
      position: getComputedStyle(select).backgroundPosition,
    })),
  );
  expect(dropdownStyles).toHaveLength(4);
  for (const style of dropdownStyles) {
    expect(style.image).toContain('svg');
    expect(style.position).toContain('6px');
  }

  const countriesBody = await (await countriesPromise).json();
  expect(countriesBody.countries).toEqual(
    expect.arrayContaining([
      { code: 'US', name: 'United States of America' },
      { code: 'JP', name: 'Japan' },
      { code: 'KR', name: 'South Korea' },
    ]),
  );

  const genresBody = await (await genresPromise).json();
  expect(genresBody.genres).toEqual(
    expect.arrayContaining([
      { id: 18, name: 'Drama' },
      { id: 28, name: 'Action' },
    ]),
  );

  const yearsBody = await (await yearsPromise).json();
  expect(yearsBody.years).toHaveLength(301);
  expect(yearsBody.years[0]).toBe(2100);
  expect(yearsBody.years[yearsBody.years.length - 1]).toBe(1800);

  const movieCards = page.locator('main li');
  await expect(movieCards).toHaveCount(20);

  // The country list is metadata, not a sample of the loaded page.
  expect(await page.getByLabel('Country').locator('option').count()).toBeGreaterThan(10);
  await expect(page.getByLabel('From year')).toHaveAttribute('min', '1800');
  await expect(page.getByLabel('From year')).toHaveAttribute('max', '2100');

  const filteredRequest = waitForCatalogRequest(page, {
    yearFrom: '2008',
    yearTo: '2008',
  });
  await page.getByLabel('From year').fill('2008');
  await page.getByLabel('To year').fill('2008');
  await filteredRequest;

  await expect(movieCards).toHaveCount(1);
  await expect(page.getByRole('heading', { level: 3, name: 'The Dark Knight' })).toBeVisible();

  await page.getByLabel('Genre').selectOption('Action');
  await page.getByLabel('Minimum rating').fill('5');
  await page.getByLabel('Country').selectOption('United States of America');
  await expect(movieCards).toHaveCount(1);
  await expect(page.getByText('1 movie')).toBeVisible();

  // Clearing restores the initial catalog. Repeated requests are served from
  // the client cache, so assert the UI state rather than demanding a new fetch.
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

test('combined content type, genre, year, country, rating and search filters reach Discover', async ({
  page,
}) => {
  await page.goto('/');
  await openFilters(page);

  await page.getByLabel('Content type').selectOption('series');
  await expect(page.getByRole('heading', { level: 2, name: 'Series' })).toBeVisible();

  await page.getByLabel('From year').fill('2008');
  await page.getByLabel('To year').fill('2008');
  await page.getByLabel('Genre').selectOption('Drama');
  await page.getByLabel('Country').selectOption('United States of America');
  await page.getByLabel('Minimum rating').fill('8');
  await page.getByLabel('Maximum rating').fill('9');

  const requestPromise = waitForCatalogRequest(
    page,
    {
      search: 'breaking',
      category: 'series',
      genre: '18',
      yearFrom: '2008',
      yearTo: '2008',
      country: 'US',
      minRating: '8',
      maxRating: '9',
    },
    ['page'],
  );
  await page.locator('#movie-search').fill('breaking');
  await requestPromise;

  const movieCards = page.locator('main li');
  await expect(movieCards).toHaveCount(1);
  await expect(page.getByRole('heading', { level: 3, name: 'Breaking Bad' })).toBeVisible();
});

test('changing a filter resets the loaded list to the first page', async ({ page }) => {
  await page.goto('/');
  await openFilters(page);

  const movieCards = page.locator('main li');
  await expect(movieCards).toHaveCount(20);
  await expect(page.getByText('Showing page 1 of 2')).toBeVisible();

  await page.getByRole('button', { name: 'Load more' }).click();
  await expect(page.getByText('Showing page 2 of 2')).toBeVisible();
  await expect(movieCards).toHaveCount(23);

  const requestPromise = waitForCatalogRequest(page, { genre: '18' }, ['page']);
  await page.getByLabel('Genre').selectOption('Drama');
  await requestPromise;

  await expect(
    page.getByRole('heading', { level: 3, name: 'The Shawshank Redemption' }),
  ).toBeVisible();
  await expect(page.getByText('Showing page 2 of 2')).toHaveCount(0);
  await expect(movieCards).toHaveCount(9);
});

test('search, filters and sorting are preserved across content types', async ({ page }) => {
  await page.goto('/');
  await openFilters(page);

  await page.getByLabel('From year').fill('2008');
  await page.getByLabel('To year').fill('2008');
  await page.getByLabel('Genre').selectOption('Drama');
  await page.getByLabel('Country').selectOption('United States of America');
  await page.getByLabel('Minimum rating').fill('8');
  await page.getByLabel('Maximum rating').fill('9');
  await page.getByLabel('Sort by').selectOption('title');
  await page.locator('#movie-search').fill('breaking');

  const requestPromise = waitForCatalogRequest(
    page,
    {
      search: 'breaking',
      category: 'series',
      genre: '18',
      yearFrom: '2008',
      yearTo: '2008',
      country: 'US',
      minRating: '8',
      maxRating: '9',
    },
    ['page'],
  );
  await page.getByLabel('Content type').selectOption('series');
  await requestPromise;

  await expect(page.getByRole('heading', { level: 2, name: 'Series' })).toBeVisible();
  await expect(page.getByRole('heading', { level: 3, name: 'Breaking Bad' })).toBeVisible();
  await expect(page.locator('main li')).toHaveCount(1);

  await expect(page.locator('#movie-search')).toHaveValue('breaking');
  await expect(page.getByLabel('From year')).toHaveValue('2008');
  await expect(page.getByLabel('To year')).toHaveValue('2008');
  await expect(page.getByLabel('Genre')).toHaveValue('Drama');
  await expect(page.getByLabel('Country')).toHaveValue('United States of America');
  await expect(page.getByLabel('Minimum rating')).toHaveValue('8');
  await expect(page.getByLabel('Maximum rating')).toHaveValue('9');
  await expect(page.getByLabel('Sort by')).toHaveValue('title');
});

test('an incompatible genre is reset when the content type changes', async ({ page }) => {
  await page.goto('/');
  await openFilters(page);

  await page.getByLabel('Genre').selectOption('Comedy');
  await expect(page.getByLabel('Genre')).toHaveValue('Comedy');

  const requestPromise = waitForCatalogRequest(page, { category: 'series' }, ['genre']);
  await page.getByLabel('Content type').selectOption('series');
  await requestPromise;

  await expect(page.getByRole('heading', { level: 3, name: 'Breaking Bad' })).toBeVisible();
  await expect(page.getByLabel('Genre')).toHaveValue('all');
});

test('user can filter movies by origin country and search the country list', async ({ page }) => {
  await page.goto('/');
  await openFilters(page);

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
  await openFilters(page);

  const movieCards = page.locator('main li');
  await expect(movieCards).toHaveCount(20);

  await page.getByLabel('Minimum rating').fill('8.1');
  await page.getByLabel('Maximum rating').fill('8.2');
  await expect(page.getByLabel('Minimum rating')).toHaveValue('8.1');
  await expect(page.getByLabel('Maximum rating')).toHaveValue('8.2');
  // The catalog has six movies rated 8.1 or 8.2.
  await expect(movieCards).toHaveCount(6);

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
  await openFilters(page);

  const movieCards = page.locator('main li');
  await expect(movieCards).toHaveCount(20);

  await page.locator('#movie-search').fill('dark');
  await expect(movieCards).toHaveCount(1);

  await page.getByLabel('From year').fill('2008');
  await page.getByLabel('To year').fill('2008');
  await expect(movieCards).toHaveCount(1);

  await page.getByLabel('Sort by').selectOption('title');
  await expect(movieCards).toHaveCount(1);
  await expect(page.locator('#movie-search')).toHaveValue('dark');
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
  await expect(page.locator('#movie-search')).toHaveValue('dark');
});

test('user can sort the movie list without a popularity option', async ({ page }) => {
  await page.goto('/');
  await openFilters(page);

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
