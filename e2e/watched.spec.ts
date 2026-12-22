import { expect, test, type Page } from '@playwright/test';
import { signUp, uniqueEmail } from './authHelpers.ts';

function signUpAda(page: Page) {
  return signUp(page, uniqueEmail('watched'), 'Ada');
}

test('signed-in user can mark a Watchlist movie as watched and see it in Watched after reload', async ({
  page,
}) => {
  await page.goto('/');
  await signUpAda(page);

  const matrixCard = page
    .locator('li')
    .filter({ has: page.getByRole('heading', { name: 'The Matrix', level: 3 }) });
  await matrixCard.getByRole('button', { name: 'Add The Matrix to Watchlist' }).click();

  await page.getByRole('button', { name: /Watchlist \(\d+\)/ }).click();
  await expect(page.getByRole('heading', { level: 2, name: 'Watchlist' })).toBeVisible();

  await page
    .locator('li')
    .filter({ has: page.getByRole('heading', { name: 'The Matrix', level: 3 }) })
    .getByRole('button', { name: 'Mark The Matrix as watched' })
    .click();

  await expect(page.getByText('Your Watchlist is empty')).toBeVisible();

  await page.getByRole('button', { name: /Watched \(\d+\)/ }).click();
  await expect(page.getByRole('heading', { level: 2, name: 'Watched' })).toBeVisible();
  await expect(page.getByRole('heading', { level: 3, name: 'The Matrix' })).toBeVisible();
  await expect(page.getByText('Science Fiction')).toBeVisible();
  await expect(page.getByText('2h 16m')).toBeVisible();
  await expect(page.getByText(/Watched on /)).toBeVisible();

  await page.reload();
  await expect(page.getByText('Hi, Ada')).toBeVisible();
  await page.getByRole('button', { name: /Watched \(\d+\)/ }).click();
  await expect(page.getByRole('heading', { level: 3, name: 'The Matrix' })).toBeVisible();
  await expect(page.getByText(/Watched on /)).toBeVisible();

  await page
    .locator('li')
    .filter({ has: page.getByRole('heading', { name: 'The Matrix', level: 3 }) })
    .getByRole('button', { name: 'Remove The Matrix from Watched' })
    .click();

  await expect(page.getByText('No watched movies yet')).toBeVisible();
});

test('guest is asked to log in or register before marking a movie as watched', async ({ page }) => {
  await page.goto('/');

  await page
    .locator('li')
    .filter({ has: page.getByRole('heading', { name: 'The Matrix', level: 3 }) })
    .getByRole('button', { name: 'View details for The Matrix' })
    .click();

  await page.getByRole('button', { name: 'Mark as watched' }).click();

  const alert = page.getByRole('alert');
  await expect(alert).toContainText('Log in or register to mark movies as watched.');
  await expect(alert.getByRole('button', { name: 'Sign up' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Mark as watched' })).toBeVisible();
});
