import { expect, request, test, type Page } from '@playwright/test';

function uniqueEmail(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`;
}

async function signUp(page: Page, email: string, firstName: string) {
  await page.getByRole('button', { name: 'Sign up' }).click();
  await page.getByLabel('First Name').fill(firstName);
  await page.getByLabel('Last Name').fill('Tester');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill('a-secure-password');
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByText(`Hi, ${firstName}`)).toBeVisible();
}

async function expectAlignedCompactHeader(page: Page) {
  const header = page.locator('header > div').first();
  const search = page.getByRole('search');
  const account = page.getByText('Hi, Alex', { exact: true }).locator('..');

  const headerBox = await header.boundingBox();
  const searchBox = await search.boundingBox();
  const accountBox = await account.boundingBox();
  expect(headerBox).not.toBeNull();
  expect(searchBox).not.toBeNull();
  expect(accountBox).not.toBeNull();

  const leftGap = searchBox!.x - headerBox!.x;
  const rightGap = headerBox!.x + headerBox!.width - (accountBox!.x + accountBox!.width);
  expect(Math.abs(leftGap - rightGap)).toBeLessThanOrEqual(8);
  expect(searchBox!.x + searchBox!.width).toBeLessThanOrEqual(accountBox!.x);

  const searchCenter = searchBox!.y + searchBox!.height / 2;
  const accountCenter = accountBox!.y + accountBox!.height / 2;
  expect(Math.abs(searchCenter - accountCenter)).toBeLessThanOrEqual(8);
}

for (const [label, width, height] of [
  ['phone', 390, 844],
  ['tablet', 900, 1000],
] as const) {
  test(`${label} header keeps Search Movie left of the Alex / Log out block`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto('/');
    await signUp(page, uniqueEmail(`${label}-header`), 'Alex');

    const search = page.getByRole('search');
    await expect(search).toBeVisible();
    await expect(page.getByRole('button', { name: 'Log out' })).toBeVisible();
    await expectAlignedCompactHeader(page);

    const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(scrollWidth).toBeLessThanOrEqual(width);
  });
}

test('desktop header keeps search and account in the header', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/');
  await signUp(page, uniqueEmail('desktop-header'), 'Alex');

  const header = page.locator('header');
  await expect(header.getByRole('search')).toHaveCount(1);
  await expect(header.getByText('Hi, Alex')).toBeVisible();
  await expect(header.getByRole('button', { name: 'Log out' })).toBeVisible();
  await expect(page.locator('main').getByRole('search')).toHaveCount(0);
});

test('all three Library tabs stay visible on a phone without horizontal scrolling', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Library section' }).click();

  const tabs = page.getByRole('navigation', { name: 'Library sections' }).getByRole('button');
  await expect(tabs).toHaveCount(3);
  await expect(tabs.nth(0)).toHaveText('Movies');
  await expect(tabs.nth(1)).toHaveText('Watchlist');
  await expect(tabs.nth(2)).toHaveText('Watched');

  for (let index = 0; index < 3; index += 1) {
    const box = await tabs.nth(index).boundingBox();
    expect(box).not.toBeNull();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(375);
  }

  const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(scrollWidth).toBeLessThanOrEqual(375);
});

test('guest Library is imported on sign up and survives logout, reload and sign in', async ({ page }) => {
  const api = await request.newContext();
  const protectedResponse = await api.get('/api/library');
  expect(protectedResponse.status()).toBe(401);
  await api.dispose();

  await page.goto('/');
  const matrixCard = page
    .locator('li')
    .filter({ has: page.getByRole('heading', { name: 'The Matrix', level: 3 }) });
  await matrixCard.getByRole('button', { name: 'Add The Matrix to Watchlist' }).click();

  const email = uniqueEmail('import');
  await signUp(page, email, 'Ada');

  await page.getByRole('button', { name: /Watchlist \(\d+\)/ }).click();
  await expect(page.getByRole('heading', { level: 3, name: 'The Matrix' })).toBeVisible();

  const storage = await page.evaluate(() => JSON.stringify(window.localStorage));
  expect(storage).not.toContain('a-secure-password');
  expect(storage).not.toContain('movienote_session');

  await page.reload();
  await expect(page.getByText('Hi, Ada')).toBeVisible();
  await page.getByRole('button', { name: /Watchlist \(\d+\)/ }).click();
  await expect(page.getByRole('heading', { level: 3, name: 'The Matrix' })).toBeVisible();

  await page.getByRole('button', { name: 'Log out' }).click();
  await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible();
  await page.getByRole('button', { name: /Watchlist \(0\)/ }).click();
  await expect(page.getByText('Your Watchlist is empty')).toBeVisible();

  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill('a-secure-password');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByText('Hi, Ada')).toBeVisible();
  await page.getByRole('button', { name: /Watchlist \(\d+\)/ }).click();
  await expect(page.getByRole('heading', { level: 3, name: 'The Matrix' })).toBeVisible();
});

test('one account cannot see or delete another account’s library data', async ({ page }) => {
  const firstEmail = uniqueEmail('first');
  const secondEmail = uniqueEmail('second');

  await page.goto('/');
  const matrixCard = page
    .locator('li')
    .filter({ has: page.getByRole('heading', { name: 'The Matrix', level: 3 }) });
  await matrixCard.getByRole('button', { name: 'Add The Matrix to Watchlist' }).click();
  await signUp(page, firstEmail, 'Grace');

  await page.getByRole('button', { name: 'Log out' }).click();
  await signUp(page, secondEmail, 'Alan');
  await page.getByRole('button', { name: /Watchlist \(0\)/ }).click();
  await expect(page.getByText('Your Watchlist is empty')).toBeVisible();

  await page.getByRole('button', { name: 'Log out' }).click();
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.getByLabel('Email').fill(firstEmail);
  await page.getByLabel('Password').fill('a-secure-password');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByText('Hi, Grace')).toBeVisible();
  await page.getByRole('button', { name: /Watchlist \(\d+\)/ }).click();
  await expect(page.getByRole('heading', { level: 3, name: 'The Matrix' })).toBeVisible();
});
