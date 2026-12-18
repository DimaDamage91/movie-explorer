import { expect, test } from '@playwright/test';

test.describe('mobile layout', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('shows a fixed bottom navigation and a compact two-column grid', async ({ page }) => {
    await page.goto('/');

    await expect(page.getByRole('heading', { level: 1, name: 'Discover movies' })).toBeVisible();

    const bottomNav = page.getByRole('navigation', { name: 'Mobile navigation' });
    await expect(bottomNav).toBeVisible();
    for (const name of ['Home', 'Movies', 'Animation', 'Series', 'Library']) {
      await expect(bottomNav.getByRole('button', { name: `${name} section` })).toBeVisible();
    }
    await expect(bottomNav.getByRole('button', { name: 'Home section' })).toHaveAttribute(
      'aria-current',
      'page',
    );

    const movieCards = page.locator('main li');
    await expect(movieCards).toHaveCount(20);

    const gridColumns = await page
      .locator('main ul')
      .first()
      .evaluate((element) => getComputedStyle(element).gridTemplateColumns.split(' ').length);
    expect(gridColumns).toBe(2);

    const posterAspect = await page
      .getByRole('img', { name: 'The Shawshank Redemption poster' })
      .evaluate((element) => getComputedStyle(element.parentElement!).aspectRatio);
    expect(posterAspect).toBe('2 / 3');

    const mainPadding = await page
      .locator('main')
      .evaluate((element) => Number.parseFloat(getComputedStyle(element).paddingBottom));
    expect(mainPadding).toBeGreaterThanOrEqual(100);

    const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(scrollWidth).toBeLessThanOrEqual(390);
  });

  test('opens and closes the mobile filter panel', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('main li')).toHaveCount(20);

    const filtersButton = page.getByRole('button', { name: 'Filters', exact: true });
    await expect(filtersButton).toBeVisible();
    await expect(page.getByLabel('From year')).not.toBeVisible();
    await expect(filtersButton).toHaveAttribute('aria-expanded', 'false');

    await filtersButton.click();

    await expect(page.getByLabel('From year')).toBeVisible();
    await expect(page.getByLabel('Genre')).toBeVisible();
    await expect(page.getByLabel('Country')).toBeVisible();
    await expect(page.getByLabel('Minimum rating')).toBeVisible();
    await expect(page.getByLabel('Sort by')).toBeVisible();
    await expect(filtersButton).toHaveAttribute('aria-expanded', 'true');

    await page.getByLabel('Genre').selectOption('Animation');
    await expect(page.locator('main li')).toHaveCount(3);

    await filtersButton.click();
    await expect(page.getByLabel('From year')).not.toBeVisible();
    await expect(filtersButton).toHaveAttribute('aria-expanded', 'false');

    await filtersButton.click();
    await expect(page.getByLabel('Genre')).toHaveValue('Animation');
  });

  test('navigates to Animation and Series and opens TV details', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('main li')).toHaveCount(20);

    const bottomNav = page.getByRole('navigation', { name: 'Mobile navigation' });
    await bottomNav.getByRole('button', { name: 'Animation section' }).click();

    await expect(page.getByRole('heading', { level: 2, name: 'Animation' })).toBeVisible();
    await expect(page.locator('main li')).toHaveCount(3);
    await expect(page.getByRole('region', { name: 'Featured movie' })).toHaveCount(0);
    await expect(page.getByRole('heading', { level: 3, name: 'Up' })).toBeVisible();
    await expect(
      bottomNav.getByRole('button', { name: 'Animation section' }),
    ).toHaveAttribute('aria-current', 'page');

    await bottomNav.getByRole('button', { name: 'Series section' }).click();

    await expect(page.getByRole('heading', { level: 2, name: 'Series' })).toBeVisible();
    await expect(page.locator('main li')).toHaveCount(4);
    await expect(page.getByRole('region', { name: 'Featured movie' })).toHaveCount(0);
    await expect(page.getByRole('heading', { level: 3, name: 'Breaking Bad' })).toBeVisible();

    await page.getByRole('button', { name: 'View details for Breaking Bad' }).click();

    await expect(page.getByRole('heading', { level: 2, name: 'Breaking Bad' })).toBeVisible();
    await expect(page.getByText('TV details')).toBeVisible();
    await expect(page.getByText('49m')).toBeVisible();
    await expect(page.getByText('8.9/10')).toBeVisible();
    await expect(page.getByTitle('Trailer: Official Trailer')).toBeVisible();
  });

  test('opens the Library section and its three visible tabs', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('main li')).toHaveCount(20);

    const bottomNav = page.getByRole('navigation', { name: 'Mobile navigation' });
    await bottomNav.getByRole('button', { name: 'Library section' }).click();

    const libraryTabs = page.getByRole('navigation', { name: 'Library sections' }).getByRole('button');
    await expect(libraryTabs).toHaveCount(3);
    await expect(libraryTabs.nth(0)).toHaveText('Movies');
    await expect(libraryTabs.nth(1)).toHaveText('Watchlist');
    await expect(libraryTabs.nth(2)).toHaveText('Watched');

    await expect(page.getByRole('heading', { level: 2, name: 'Watchlist' })).toBeVisible();
    await expect(page.getByText('Your Watchlist is empty')).toBeVisible();
    await expect(bottomNav.getByRole('button', { name: 'Library section' })).toHaveAttribute(
      'aria-current',
      'page',
    );

    await page.getByRole('button', { name: 'Watched tab' }).click();

    await expect(page.getByRole('heading', { level: 2, name: 'Watched' })).toBeVisible();
    await expect(page.getByText('No watched movies yet')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Watched tab' })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });
});
