import { expect, test } from '@playwright/test';

const site = (process.env.DEMO_URL ?? 'http://localhost:4319/').replace(/\/?$/, '/');

test('docs navigation and local search work from both public headers @mobile', async ({ page }) => {
  for (const path of ['', 'demo/']) {
    await page.goto(site + path);
    await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Docs' }).click();
    await expect(page).toHaveURL(`${site}docs/`);
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Say No More');
  }
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  await page.getByRole('searchbox').fill('HTTP API');
  await page.locator('.VPLocalSearchBox a[href*="/api/"]').first().click();
  await expect(page.locator('link[rel=canonical]')).toHaveAttribute('href', 'https://saynomore.app/docs/api/');
  await expect(page.getByRole('link', { name: 'Edit this page on GitHub' })).toHaveAttribute('href', /edit\/main\/docs\/api\/index.md$/);
  await expect(page.locator('button.copy').first()).toBeAttached();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
