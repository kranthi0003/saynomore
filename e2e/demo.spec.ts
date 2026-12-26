import { expect, test } from '@playwright/test';

const demoUrl = (process.env.DEMO_URL ?? 'http://localhost:4319/').replace(/\/?$/, '/');
const card = (page: import('@playwright/test').Page, name: string) =>
  page.locator('.sub').filter({ has: page.locator('h3', { hasText: new RegExp(`^${name.replace(/[+()]/g, '\\$&')}$`) }) }).first();

test('landing page links to the demo and install guide @mobile', async ({ page }) => {
  await page.goto(demoUrl);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('subscription money leaks');
  await expect(page.getByRole('link', { name: /Try the live demo/ })).toHaveAttribute('href', './demo/');
  await expect(page.locator('#install-cmd')).toContainText('docker compose up -d');
});

test('demo finds leaks, builds a plan and opens the cancel kit @mobile', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${demoUrl}demo/`);
  await expect(page.getByText('Live demo with')).toBeVisible();
  await expect(page.locator('.hero-label')).toHaveText('You could save up to');
  for (const name of ['Netflix', 'cult.fit', 'Amazon Prime', 'Spotify', 'JioSaavn Pro']) await expect(card(page, name)).toBeVisible();
  await expect(card(page, 'Netflix')).toContainText('Price went up');
  await expect(card(page, 'cult.fit')).toContainText('Trial turned paid');
  await expect(card(page, 'Amazon Prime')).toContainText('Annual renewal coming');

  await card(page, 'Netflix').getByRole('button', { name: /Cancel$/ }).click();
  await expect(page.locator('.hero-label')).toHaveText('Your plan saves');
  await expect(page.locator('.plan')).toContainText('Cancel Netflix');
  await expect(page.locator('.plan-total')).toContainText('₹7,788');

  await card(page, 'Netflix').getByRole('button', { name: /Cancel kit/ }).click();
  const kit = page.locator('dialog[open]');
  await expect(kit.getByRole('link', { name: /Open the cancel page/ })).toHaveAttribute('href', 'https://www.netflix.com/cancelplan');
  await expect(kit.locator('textarea')).toHaveValue(/Please cancel my Netflix subscription/);
  await kit.getByRole('tab', { name: 'Refund request' }).click();
  await expect(kit.locator('textarea')).toHaveValue(/the price increased/);
  const download = page.waitForEvent('download');
  await kit.getByRole('button', { name: /Remind me/ }).click();
  expect((await download).suggestedFilename()).toBe('remind-netflix.ics');
  await kit.getByRole('button', { name: 'Close' }).click();

  await page.getByRole('button', { name: /US \(\$\)/ }).click();
  await expect(card(page, 'Headspace')).toContainText('Trial turned paid');
  expect(errors).toEqual([]);
});

test('demo is read-only and never uploads', async ({ page }) => {
  await page.goto(`${demoUrl}demo/#/import`);
  await expect(page.getByText('This public demo is read-only')).toBeVisible();
});
