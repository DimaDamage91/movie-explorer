import { readFile } from 'node:fs/promises';
import { expect, type Page } from '@playwright/test';

const LINK_LOG = 'test-results/auth-links.log';

export function uniqueEmail(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`;
}

export async function latestLinkFor(email: string, pathname: string): Promise<string> {
  const content = await readFile(LINK_LOG, 'utf8');
  const lines = content.split('\n').filter((line) => line.includes(`for ${email}: `));
  const line = lines.at(-1);
  if (!line) throw new Error(`No ${pathname} link logged for ${email}`);
  const url = new URL(line.split(' ').at(-1) as string);
  expect(url.pathname).toBe(pathname);
  return url.toString();
}

export async function signIn(page: Page, email: string, password = 'a-secure-password') {
  const form = page.locator('form').filter({ has: page.locator('input[name="password"]') });
  if ((await form.count()) === 0) {
    await page.getByRole('button', { name: 'Sign in' }).first().click();
  }
  await page.getByLabel('Email').fill(email);
  await page.locator('input[name="password"]').fill(password);
  await form.getByRole('button', { name: 'Sign in' }).click();
}

export async function signUp(page: Page, email: string, firstName: string, lastName = 'Tester') {
  await page.getByRole('button', { name: 'Sign up' }).first().click();
  await page.getByLabel('First Name').fill(firstName);
  await page.getByLabel('Last Name').fill(lastName);
  await page.getByLabel('Email').fill(email);
  await page.locator('input[name="password"]').fill('a-secure-password');
  await page.getByRole('button', { name: 'Create account' }).click();

  await expect(page.getByRole('heading', { name: 'Check your email' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Resend email' })).toBeVisible();
  await expect(page.getByText(`Hi, ${firstName}`)).toHaveCount(0);

  const verifyUrl = await latestLinkFor(email, '/verify-email');
  await page.goto(verifyUrl);
  await expect(page.getByRole('heading', { name: 'Confirm your email' })).toBeVisible();
  await page.getByRole('button', { name: 'Confirm email' }).click();
  await expect(page.getByRole('status')).toContainText('Your email is confirmed');
  await page.getByRole('button', { name: 'Go to sign in' }).click();

  await signIn(page, email);
  await expect(page.getByText(`Hi, ${firstName}`)).toBeVisible();
}
