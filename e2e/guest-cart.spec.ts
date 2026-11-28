import { expect, test } from '@playwright/test';
import { logout, signupFreshUser, trackPageErrors } from './helpers';

test('guest cart merges on login and owned items cannot be re-added', async ({ page }) => {
  const errors = trackPageErrors(page);

  const { email, password } = await signupFreshUser(page, 'Guest Merge User');
  await logout(page);

  // Add 2 tracks as guest
  const addButtons = page.getByRole('button', { name: /^Add .* to cart$/i });
  await expect(addButtons.first()).toBeVisible();
  const firstLabel = await addButtons.first().getAttribute('aria-label');
  const firstTitle = firstLabel!.replace(/^Add /, '').replace(/ to cart$/, '');

  await addButtons.first().click();
  const drawer = page.getByRole('dialog', { name: 'Shopping cart' });
  await expect(drawer).toBeVisible();
  await drawer.getByRole('button', { name: 'Close cart' }).click();

  await addButtons.first().click();
  await expect(drawer).toBeVisible();
  await expect(drawer.getByRole('heading', { name: 'Your cart (2)' })).toBeVisible();

  // Checkout redirects guest to login
  await drawer.getByRole('button', { name: 'Checkout' }).click();
  await expect(page).toHaveURL(/\/login\?next=%2Fcheckout/);

  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Log in' }).click();

  await expect(page).toHaveURL('/checkout');
  await expect(page.getByText(firstTitle)).toBeVisible();

  await page.getByRole('button', { name: 'Pay now' }).click();
  await page.getByRole('button', { name: /Pay ₹.*\(test\)/i }).click();
  await expect(page.getByRole('heading', { name: 'Order confirmed' })).toBeVisible();

  // Verify owned item shows "Owned" and cannot be re-added
  await page.goto('/');
  const rowLink = page.getByRole('link', { name: firstTitle }).first();
  await rowLink.click();
  await expect(page).toHaveURL(/\/track\//);
  await expect(page.getByText('Owned', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Add to cart' })).toHaveCount(0);

  expect(errors).toEqual([]);
});
