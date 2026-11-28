import path from 'node:path';
import { expect, test } from '@playwright/test';
import { logout, signupFreshUser, trackPageErrors } from './helpers';

test('admin publishes an album with track upload and normal user gets 403', async ({ page }) => {
  const errors = trackPageErrors(page);
  const stamp = Date.now();
  const artistName = `E2E Artist ${stamp}`;
  const albumTitle = `E2E Album ${stamp}`;

  await page.goto('/login');
  await page.getByLabel('Email').fill('admin@soundshelf.test');
  await page.getByLabel('Password').fill('Admin@12345');
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(page).toHaveURL('/');

  await page.goto('/admin/albums/new');
  await page.getByRole('button', { name: 'Add artist' }).click();
  await page.getByLabel('New artist name').fill(artistName);
  await page.getByLabel('New artist bio').fill('Automated E2E test artist');
  await page.getByRole('button', { name: 'Save artist' }).click();
  await expect(page.getByLabel('Artist', { exact: true })).toContainText(artistName);

  await page.getByLabel('Album title').fill(albumTitle);
  await page.getByLabel('Genre').fill('Electronic');
  await page.getByLabel('Price (₹)').fill('215');

  const coverPath = path.join(__dirname, 'fixtures', 'cover.svg');
  await page.locator('input[type="file"][accept*="image"]').setInputFiles(coverPath);
  await expect(page.getByAltText('Album cover preview')).toBeVisible();

  await page.getByRole('button', { name: 'Create album' }).click();
  await expect(page).toHaveURL(/\/admin\/albums\/[0-9a-f-]+$/);

  await page.getByLabel('Track title').fill('E2E Opening');
  await page.getByLabel('Track #').fill('1');
  await page.getByLabel('Price (₹)', { exact: true }).last().fill('20');
  const mp3Path = path.join(__dirname, 'fixtures', 'tiny.mp3');
  await page.locator('input[type="file"][accept*="audio"]').setInputFiles(mp3Path);
  await page.getByRole('button', { name: 'Upload & add track' }).click();

  await expect(page.getByText('Preview ready')).toBeVisible({ timeout: 20_000 });

  await page.goto('/');
  await expect(page.getByRole('link', { name: albumTitle, exact: true })).toBeVisible();

  await logout(page);
  await signupFreshUser(page, 'Regular Listener');
  await page.goto('/admin');
  await expect(page.getByRole('heading', { name: '403 — Forbidden' })).toBeVisible();

  expect(errors).toEqual([]);
});
