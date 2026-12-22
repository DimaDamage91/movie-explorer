import { expect, test, type Page } from '@playwright/test';
import { signUp, uniqueEmail } from './authHelpers.ts';

function signUpAda(page: Page) {
  return signUp(page, uniqueEmail('watchlist'), 'Ada');
}

test('signed-in user can add and remove a movie from Watchlist and it persists after reload', async ({
  page,
}) => {
  await page.goto('/');
  await signUpAda(page);

  const matrixCard = page
    .locator('li')
    .filter({ has: page.getByRole('heading', { name: 'The Matrix', level: 3 }) });
  await matrixCard.getByRole('button', { name: 'Add The Matrix to Watchlist' }).click();

  await expect(matrixCard.getByText('In Watchlist')).toBeVisible();
  await expect(
    matrixCard.getByRole('button', { name: 'Remove The Matrix from Watchlist' }),
  ).toBeVisible();

  await page.getByRole('button', { name: /Watchlist \(\d+\)/ }).click();
  await expect(page.getByRole('heading', { level: 2, name: 'Watchlist' })).toBeVisible();
  await expect(page.getByRole('heading', { level: 3, name: 'The Matrix' })).toBeVisible();
  await expect(page.getByText('Science Fiction')).toBeVisible();
  await expect(page.getByText('2h 16m')).toBeVisible();

  await page.reload();
  await expect(page.getByText('Hi, Ada')).toBeVisible();

  await page.getByRole('button', { name: /Watchlist \(\d+\)/ }).click();
  await expect(page.getByRole('heading', { level: 3, name: 'The Matrix' })).toBeVisible();
  await expect(page.getByText('In Watchlist').first()).toBeVisible();

  await page
    .locator('li')
    .filter({ has: page.getByRole('heading', { name: 'The Matrix', level: 3 }) })
    .getByRole('button', { name: 'Remove The Matrix from Watchlist' })
    .click();

  await expect(page.getByText('Your Watchlist is empty')).toBeVisible();
  await expect(page.getByRole('heading', { level: 3, name: 'The Matrix' })).toHaveCount(0);
});

test('guest is asked to log in or register before adding a movie to Watchlist', async ({ page }) => {
  await page.goto('/');

  const matrixCard = page
    .locator('li')
    .filter({ has: page.getByRole('heading', { name: 'The Matrix', level: 3 }) });
  await matrixCard.getByRole('button', { name: 'Add The Matrix to Watchlist' }).click();

  const alert = page.getByRole('alert');
  await expect(alert).toContainText('Log in or register to add movies to your Watchlist.');
  await expect(alert.getByRole('button', { name: 'Sign in' })).toBeVisible();
  await expect(alert.getByRole('button', { name: 'Sign up' })).toBeVisible();
  await expect(
    matrixCard.getByRole('button', { name: 'Add The Matrix to Watchlist' }),
  ).toBeVisible();
});
