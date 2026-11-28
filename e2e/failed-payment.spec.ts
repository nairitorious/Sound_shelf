import { expect, test } from '@playwright/test';
import { signupFreshUser, trackPageErrors } from './helpers';

test('failed payment preserves cart and succeeds on retry', async ({ page }) => {
  const errors = trackPageErrors(page);

  await signupFreshUser(page, 'Retry Listener');

  await page.getByRole('button', { name: /^Add .* to cart$/i }).first().click();
  const drawer = page.getByRole('dialog', { name: 'Shopping cart' });
  await expect(drawer).toBeVisible();
  await drawer.getByRole('button', { name: 'Checkout' }).click();

  await expect(page).toHaveURL('/checkout');
  await page.getByRole('button', { name: 'Pay now' }).click();
  await page.getByRole('button', { name: 'Simulate failed payment' }).click();

  await expect(page).toHaveURL(/\/order\/.*\/confirmation/);
  await expect(page.getByRole('heading', { name: 'Payment failed' })).toBeVisible();

  await page.getByRole('link', { name: 'Back to cart' }).click();
  await expect(page).toHaveURL('/cart');
  await expect(page.getByText('Items (1)')).toBeVisible();

  await page.getByRole('button', { name: 'Checkout' }).click();
  await expect(page).toHaveURL('/checkout');
  await page.getByRole('button', { name: 'Pay now' }).click();
  await page.getByRole('button', { name: /Pay ₹.*\(test\)/i }).click();

  await expect(page).toHaveURL(/\/order\/.*\/confirmation/);
  await expect(page.getByRole('heading', { name: 'Order confirmed' })).toBeVisible();
  expect(errors).toEqual([]);
});
