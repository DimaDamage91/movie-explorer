import { expect, request, test, type Page } from '@playwright/test';
import { latestLinkFor, signIn, signUp, uniqueEmail } from './authHelpers.ts';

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

test('unverified users cannot sign in and can resend the confirmation email', async ({ page }) => {
  const email = uniqueEmail('unverified');
  await page.goto('/');
  await page.getByRole('button', { name: 'Sign up' }).first().click();
  await page.getByLabel('First Name').fill('Ada');
  await page.getByLabel('Last Name').fill('Lovelace');
  await page.getByLabel('Email').fill(email);
  await page.locator('input[name="password"]').fill('a-secure-password');
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByRole('heading', { name: 'Check your email' })).toBeVisible();

  await page.goto('/');
  await signIn(page, email);
  await expect(page.getByRole('alert')).toContainText('Please confirm your email before signing in.');

  await page.getByRole('button', { name: 'Resend email' }).click();
  await expect(page.getByRole('status')).toContainText('new verification link');

  const verifyUrl = await latestLinkFor(email, '/verify-email');
  await page.goto(verifyUrl);
  await page.getByRole('button', { name: 'Confirm email' }).click();
  await expect(page.getByRole('status')).toContainText('Your email is confirmed');
  await page.getByRole('button', { name: 'Go to sign in' }).click();
  await signIn(page, email);
  await expect(page.getByText('Hi, Ada')).toBeVisible();
});

test('guest library actions are blocked and no browser data is imported on sign up', async ({ page }) => {
  const api = await request.newContext();
  const protectedResponse = await api.get('/api/library');
  expect(protectedResponse.status()).toBe(401);
  await api.dispose();

  await page.goto('/');
  const matrixCard = page
    .locator('li')
    .filter({ has: page.getByRole('heading', { name: 'The Matrix', level: 3 }) });
  await matrixCard.getByRole('button', { name: 'Add The Matrix to Watchlist' }).click();

  const alert = page.getByRole('alert');
  await expect(alert).toContainText('Log in or register to add movies to your Watchlist.');
  await expect(alert.getByRole('button', { name: 'Sign in' })).toBeVisible();
  await expect(alert.getByRole('button', { name: 'Sign up' })).toBeVisible();

  const email = uniqueEmail('no-import');
  await signUp(page, email, 'Ada');

  await page.getByRole('button', { name: /Watchlist \(0\)/ }).click();
  await expect(page.getByText('Your Watchlist is empty')).toBeVisible();

  const storage = await page.evaluate(() => JSON.stringify(window.localStorage));
  expect(storage).not.toContain('a-secure-password');
  expect(storage).not.toContain('movienote_session');
  expect(storage).not.toContain('movie-explorer.watchlist');
  expect(storage).not.toContain('movie-explorer.watched');
  expect(storage).not.toContain('movie-explorer.history');

  await page.reload();
  await expect(page.getByText('Hi, Ada')).toBeVisible();
  await page.getByRole('button', { name: /Watchlist \(0\)/ }).click();
  await expect(page.getByText('Your Watchlist is empty')).toBeVisible();
});

test('one account cannot see or delete another account’s library data', async ({ page }) => {
  const firstEmail = uniqueEmail('first');
  const secondEmail = uniqueEmail('second');

  await page.goto('/');
  await signUp(page, firstEmail, 'Grace');

  const matrixCard = page
    .locator('li')
    .filter({ has: page.getByRole('heading', { name: 'The Matrix', level: 3 }) });
  await matrixCard.getByRole('button', { name: 'Add The Matrix to Watchlist' }).click();
  await expect(
    matrixCard.getByRole('button', { name: 'Remove The Matrix from Watchlist' }),
  ).toBeVisible();

  await page.getByRole('button', { name: 'Log out' }).click();
  await signUp(page, secondEmail, 'Alan');
  await page.getByRole('button', { name: /Watchlist \(0\)/ }).click();
  await expect(page.getByText('Your Watchlist is empty')).toBeVisible();

  await page.getByRole('button', { name: 'Log out' }).click();
  await signIn(page, firstEmail);
  await expect(page.getByText('Hi, Grace')).toBeVisible();
  await page.getByRole('button', { name: /Watchlist \(\d+\)/ }).click();
  await expect(page.getByRole('heading', { level: 3, name: 'The Matrix' })).toBeVisible();
});

test('email change requires the current password and confirmation at the new address', async ({ page }) => {
  const email = uniqueEmail('change');
  const newEmail = uniqueEmail('changed');
  await page.goto('/');
  await signUp(page, email, 'Ada');

  await page.getByRole('button', { name: 'Open My Account' }).click();
  await page.getByLabel('New Email').fill(newEmail);
  await page.getByLabel('Current password').fill('wrong-password');
  await page.getByRole('button', { name: 'Send confirmation link' }).click();
  await expect(page.getByRole('alert')).toContainText('Current password is incorrect');
  expect(await page.evaluate(() => JSON.stringify(window.localStorage))).not.toContain('changed');

  await page.getByLabel('Current password').fill('a-secure-password');
  await page.getByRole('button', { name: 'Send confirmation link' }).click();
  await expect(page.getByRole('status')).toContainText('Your current email stays active');

  const changeUrl = await latestLinkFor(newEmail, '/confirm-email-change');
  await page.goto(changeUrl);
  await page.getByRole('button', { name: 'Confirm new email' }).click();
  await expect(page.getByRole('status')).toContainText('Your email address has been updated');
  await page.getByRole('button', { name: 'Back to movies' }).last().click();
  await expect(page.getByText('Hi, Ada')).toBeVisible();

  await page.getByRole('button', { name: 'Log out' }).click();
  await signIn(page, newEmail);
  await expect(page.getByText('Hi, Ada')).toBeVisible();
});

test('forgot password sends a reset link and invalidates previous sessions', async ({ page }) => {
  const email = uniqueEmail('reset');
  await page.goto('/');
  await signUp(page, email, 'Ada');

  await page.getByRole('button', { name: 'Log out' }).click();
  await page.getByRole('button', { name: 'Sign in' }).first().click();
  await page.getByRole('button', { name: 'Forgot Password?' }).click();
  await page.getByLabel('Email').fill(email);
  await page.getByRole('button', { name: 'Send reset link' }).click();
  await expect(page.getByRole('status')).toContainText('a password reset link has been sent');

  const resetUrl = await latestLinkFor(email, '/reset-password');
  await page.goto(resetUrl);
  await page.locator('input[name="newPassword"]').fill('a-new-password');
  await page.locator('input[name="confirmPassword"]').fill('a-new-password');
  await page.getByRole('button', { name: 'Reset password' }).click();
  await expect(page.getByRole('status')).toContainText('Your password has been reset');
  await page.getByRole('button', { name: 'Go to sign in' }).click();

  await signIn(page, email, 'a-secure-password');
  await expect(page.getByRole('alert')).toContainText('Email or password is incorrect');
  await signIn(page, email, 'a-new-password');
  await expect(page.getByText('Hi, Ada')).toBeVisible();
});
