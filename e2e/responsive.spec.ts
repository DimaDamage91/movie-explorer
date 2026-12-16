import { expect, test } from '@playwright/test';

test.describe('tablet layout', () => {
  test.use({ viewport: { width: 900, height: 1000 } });

  test('uses compact navigation, collapsible filters and a three-column grid', async ({
    page,
  }) => {
    await page.goto('/');
    await expect(page.locator('main li')).toHaveCount(20);

    await expect(page.getByRole('navigation', { name: 'Main navigation' })).toBeHidden();
    await expect(page.getByRole('navigation', { name: 'Mobile navigation' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Filters', exact: true })).toBeVisible();
    await expect(page.getByLabel('From year')).toBeHidden();

    const gridColumns = await page
      .locator('main ul')
      .first()
      .evaluate((element) => getComputedStyle(element).gridTemplateColumns.split(' ').length);
    expect(gridColumns).toBe(3);

    // Tablets get a centered floating bar instead of the full-width phone strip.
    const bottomNav = page.getByRole('navigation', { name: 'Mobile navigation' });
    const navBox = await bottomNav.boundingBox();
    expect(navBox).not.toBeNull();
    expect(navBox!.width).toBeLessThan(768);
    expect(navBox!.x).toBeGreaterThan(0);
  });

  test('keeps the bottom navigation while browsing Animation', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('main li')).toHaveCount(20);

    const bottomNav = page.getByRole('navigation', { name: 'Mobile navigation' });
    await bottomNav.getByRole('button', { name: 'Animation section' }).click();

    await expect(page.getByRole('heading', { level: 2, name: 'Animation' })).toBeVisible();
    await expect(page.getByRole('heading', { level: 3, name: 'Up' })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Featured movie' })).toHaveCount(0);
    await expect(bottomNav).toBeVisible();
  });
});

test.describe('desktop layout', () => {
  test.use({ viewport: { width: 1280, height: 900 } });

  test('keeps filters collapsed until the Filters button is pressed', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('main li')).toHaveCount(20);

    await expect(page.getByRole('navigation', { name: 'Main navigation' })).toBeVisible();
    await expect(page.getByRole('navigation', { name: 'Mobile navigation' })).toBeHidden();
    const filtersButton = page.getByRole('button', { name: 'Filters', exact: true });
    await expect(filtersButton).toBeVisible();
    await expect(page.getByLabel('From year')).toBeHidden();
    await expect(page.getByRole('region', { name: 'Featured movie' })).toBeVisible();

    await filtersButton.click();
    const contentType = page.getByLabel('Content type');
    await expect(contentType).toBeVisible();

    await contentType.selectOption('animation');
    await expect(page.getByRole('heading', { level: 2, name: 'Animation' })).toBeVisible();
    await expect(page.getByRole('heading', { level: 3, name: 'Up' })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Featured movie' })).toHaveCount(0);

    await contentType.selectOption('series');
    await expect(page.getByRole('heading', { level: 2, name: 'Series' })).toBeVisible();
    await expect(page.getByRole('heading', { level: 3, name: 'Breaking Bad' })).toBeVisible();
    await expect(page.getByLabel('Sort by')).toBeVisible();
    await expect(page.getByRole('region', { name: 'Featured movie' })).toHaveCount(0);

    await contentType.selectOption('movies');
    await expect(page.getByRole('heading', { level: 2, name: 'Movies' })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Featured movie' })).toHaveCount(0);

    await page.getByRole('button', { name: 'Movie Explorer' }).click();
    await expect(page.getByRole('region', { name: 'Featured movie' })).toBeVisible();

    const gridColumns = await page
      .locator('main ul')
      .first()
      .evaluate((element) => getComputedStyle(element).gridTemplateColumns.split(' ').length);
    expect(gridColumns).toBe(4);
  });
});
