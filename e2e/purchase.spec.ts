import fs from 'node:fs';
import { expect, test } from '@playwright/test';
import { signupFreshUser, trackPageErrors } from './helpers';

test('user can sign up, search, preview, purchase, and download MP3', async ({ page }) => {
  const errors = trackPageErrors(page);

  await signupFreshUser(page, 'Buyer One');

  await page.getByLabel('Search music').fill('Neon');
  await page.getByLabel('Search music').press('Enter');
  await expect(page).toHaveURL(/\/search\?q=Neon/);

  const firstPlayBtn = page.getByRole('button', { name: /Play preview of/i }).first();
  await expect(firstPlayBtn).toBeVisible();
  await firstPlayBtn.click();

  const player = page.getByRole('complementary', { name: 'Audio preview player' });
  await expect(player).toBeVisible();
  await expect(player.getByRole('button', { name: 'Pause preview' })).toBeVisible();

  await expect(async () => {
    const val = Number(await player.getByLabel('Seek preview').inputValue());
    expect(val).toBeGreaterThan(0);
  }).toPass({ timeout: 10_000 });

  await page.getByRole('button', { name: /^Add .* to cart$/i }).first().click();

  const drawer = page.getByRole('dialog', { name: 'Shopping cart' });
  await expect(drawer).toBeVisible();
  await drawer.getByRole('button', { name: 'Checkout' }).click();

  await expect(page).toHaveURL('/checkout');
  await page.getByRole('button', { name: 'Pay now' }).click();
  await page.getByRole('button', { name: /Pay ₹.*\(test\)/i }).click();

  await expect(page).toHaveURL(/\/order\/.*\/confirmation/);
  await expect(page.getByRole('heading', { name: 'Order confirmed' })).toBeVisible();

  await page.getByRole('link', { name: 'Go to My library' }).click();
  await expect(page).toHaveURL('/library');

  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: /^Download /i }).first().click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/\.mp3$/i);
  const downloadedPath = await download.path();
  expect(downloadedPath).toBeTruthy();
  expect(fs.statSync(downloadedPath!).size).toBeGreaterThan(1000);

  await expect(page.getByText('4 downloads left')).toBeVisible();
  expect(errors).toEqual([]);
});
