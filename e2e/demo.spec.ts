import { expect, test } from '@playwright/test';

const demoUrl = (process.env.DEMO_URL ?? 'http://localhost:4319/').replace(/\/?$/, '/');
const charge = (page: import('@playwright/test').Page, name: string) =>
  page.getByRole('button', { name: new RegExp(`^${name}`) });

test('public previews identify the canonical page without running JavaScript', async ({ browser }) => {
  const page = await browser.newPage({ javaScriptEnabled: false });
  for (const path of ['', 'demo/']) {
    await page.goto(`${demoUrl}${path}`);
    const url = `https://saynomore.app/${path}`;
    await expect(page.locator('link[rel=canonical]')).toHaveAttribute('href', url);
    await expect(page.locator('meta[property="og:url"]')).toHaveAttribute('content', url);
    await expect(page.locator('meta[property="og:image"]')).toHaveAttribute('content', 'https://saynomore.app/screenshot.png');
  }
  await page.close();
});

test('landing page links to the demo and install guide @mobile', async ({ page }) => {
  await page.goto(demoUrl);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('subscriptions');
  await page.getByRole('link', { name: 'Download / Self-host' }).click();
  const install = page.locator('#install');
  await expect(install.getByRole('link', { name: /Apple Silicon/ })).toHaveAttribute('href', /latest\/download\/SayNoMore-arm64\.dmg$/);
  await expect(install.getByRole('link', { name: /Intel Mac/ })).toHaveAttribute('href', /latest\/download\/SayNoMore-x64\.dmg$/);
  await install.getByText('Docker & Compose').click();
  await expect(page.locator('#install-cmd')).toContainText('docker compose up -d');
  await install.getByText('Command line', { exact: true }).click();
  await expect(page.locator('#cli-cmd')).toContainText('saynomore.tgz start --port');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByRole('link', { name: /Try the demo/ }).click();
  await expect(page.getByRole('button', { name: /Start review/ })).toBeInViewport();
  await page.getByRole('link', { name: /Self-host/ }).click();
  await expect(page).toHaveURL(`${demoUrl}#install`);
  await expect(install).toBeInViewport();
});

test('sample savings and AI examples work without sending data @mobile', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const calls: string[] = [];
  page.on('request', (request) => {
    if (['fetch', 'xhr'].includes(request.resourceType())) calls.push(request.url());
  });
  await page.goto(demoUrl);
  const total = page.getByRole('status', { name: 'Estimated savings' });
  await expect(total).toHaveText('₹2,988 / year');
  await page.getByRole('checkbox', { name: /gym plan/ }).check();
  await expect(total).toHaveText('₹14,976 / year');
  for (const item of await page.getByRole('checkbox').all()) await item.uncheck();
  await expect(total).toHaveText('₹0 / year');
  const ai = page.getByRole('region', { name: /Give AI/ });
  await expect(ai.getByText(/Low confidence/)).toBeVisible();
  await ai.getByRole('button', { name: 'Compare' }).press('Enter');
  await expect(ai.getByText(/Ad-supported tier/)).toBeVisible();
  await expect(ai.getByText(/Low confidence/)).toBeHidden();
  await ai.getByRole('button', { name: 'Draft' }).click();
  await expect(ai.getByText(/Subject: Refund/)).toBeVisible();
  await expect(ai.getByRole('button', { pressed: true })).toHaveText('Draft');
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
  expect(calls).toEqual([]);
});

test('subscription spending distinguishes actual charges from estimates @mobile', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-26T12:00:00Z'));
  await page.goto(`${demoUrl}demo/`);
  const summary = page.getByRole('region', { name: 'Subscription spending' });
  await expect(summary).toContainText('₹4,701');
  await expect(summary).toContainText('₹56,411 / year');
  const chart = summary.getByRole('figure');
  await expect(chart.getByRole('radio')).toHaveCount(12);
  await expect(chart).toContainText('Dec 1–22, 2026');
  await expect(chart).toContainText('₹4,227');
  await chart.getByRole('radio', { name: /Jan 1–31/ }).check();
  await expect(chart).toContainText('₹4,271');
  await page.keyboard.press('ArrowRight');
  await expect(chart).toContainText('₹2,772');
  await page.getByRole('combobox', { name: 'Demo sample' }).selectOption('US');
  await expect(summary).toContainText('$188.51');
  await expect(chart).toContainText('$173.94');
  await expect(summary).not.toContainText('₹');
});

test('demo finds leaks, builds a plan and opens the cancel kit @mobile', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${demoUrl}demo/`);
  await expect(page.getByRole('button', { name: /To review/, pressed: true })).toBeVisible();
  await expect(charge(page, 'Netflix')).toBeInViewport();
  await expect(charge(page, 'Netflix')).toContainText('Price went up from ₹499');
  await expect(charge(page, 'cult.fit')).toContainText('Trial became a paid plan');
  await expect(charge(page, 'Amazon Prime')).toContainText('Annual renewal coming up');
  await expect(charge(page, 'Spotify')).toContainText('2 music services');
  await expect(charge(page, 'JioSaavn Pro')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Plan to cancel' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Download CSV' })).toHaveCount(0);
  await charge(page, 'Netflix').click();
  const review = page.getByRole('dialog', { name: 'Netflix' });
  await expect(review).toContainText('₹499 → ₹649');
  await review.getByText(/Charge history/).click();
  await expect(review.getByRole('table')).toContainText('₹499');
  await review.getByRole('button', { name: 'Plan to cancel' }).click();
  await expect(charge(page, 'Netflix')).toHaveCount(0);
  await page.getByRole('button', { name: /My plan/ }).click();
  await expect(page.getByRole('heading', { name: /Estimated savings/ })).toContainText('₹7,788/year');
  await expect(page.getByText('Cancel Netflix')).toBeVisible();
  await page.getByRole('button', { name: 'How to cancel' }).click();
  const kit = page.getByRole('dialog');
  await expect(kit.getByRole('link', { name: /Open the cancel page/ })).toHaveAttribute('href', 'https://www.netflix.com/cancelplan');
  await kit.getByText('Cancellation and refund emails').click();
  await expect(kit.locator('textarea')).toHaveValue(/Please cancel my Netflix subscription/);
  await kit.getByRole('tab', { name: 'Refund request' }).click();
  await expect(kit.locator('textarea')).toHaveValue(/the price increased/);
  const download = page.waitForEvent('download');
  await kit.getByRole('button', { name: /Remind me/ }).click();
  expect((await download).suggestedFilename()).toBe('remind-netflix.ics');
  await kit.getByRole('button', { name: 'Close' }).click();

  await page.getByRole('combobox', { name: 'Demo sample' }).selectOption('US');
  await expect(charge(page, 'Headspace')).toContainText('Trial became a paid plan');
  await expect(page.getByRole('button', { name: /My plan/ })).toContainText('0');
  expect(errors).toEqual([]);
});

test('review queue supports keep, downgrade, correction and export @mobile', async ({ page }) => {
  await page.goto(`${demoUrl}demo/`);
  await page.getByRole('button', { name: /Start review/ }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toHaveAccessibleName('cult.fit');
  await dialog.getByRole('button', { name: 'Keep' }).click();
  await expect(charge(page, 'cult.fit')).toHaveCount(0);
  await page.getByRole('button', { name: /Review next/ }).click();
  await expect(dialog).toHaveAccessibleName('Netflix');
  await dialog.getByRole('button', { name: 'Downgrade' }).click();
  const input = dialog.getByRole('spinbutton', { name: /New price per month/ });
  await input.fill('700');
  await dialog.getByRole('button', { name: 'Save downgrade' }).click();
  await expect(input).toBeFocused();
  await input.fill('499');
  await dialog.getByRole('button', { name: 'Save downgrade' }).click();
  await page.getByRole('button', { name: /My plan/ }).click();
  await expect(page.getByRole('heading', { name: /Estimated savings/ })).toContainText('₹1,800/year');
  await page.getByText('Report details and exports').click();
  await page.getByRole('button', { name: 'Preview report' }).click();
  await expect(dialog).toContainText('Savings from your decisions: ₹1,800/year');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Edit' }).click();
  await dialog.getByRole('button', { name: 'Clear decision' }).click();
  await expect(page.getByText(/No changes planned/)).toBeVisible();
  await page.getByRole('button', { name: /To review/ }).click();
  await expect(charge(page, 'Netflix')).toBeVisible();
  await page.getByRole('button', { name: /^All/ }).click();
  await page.getByRole('combobox', { name: 'Filter subscriptions' }).selectOption('trial-converted');
  await expect(charge(page, 'cult.fit')).toContainText('Keeping');
  await expect(charge(page, 'Netflix')).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('demo is read-only and never uploads', async ({ page }) => {
  await page.goto(`${demoUrl}demo/#/import`);
  await expect(page.getByText('This public demo is read-only')).toBeVisible();
  await expect(page.locator('input[type=file]')).toHaveCount(0);
});
