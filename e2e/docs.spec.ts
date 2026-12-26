import { expect, test } from '@playwright/test';

const site = (process.env.DEMO_URL ?? 'http://localhost:4319/').replace(/\/?$/, '/');

test('the credit stays separate from the home link on narrow screens', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  for (const path of ['', 'demo/', 'docs/']) {
    await page.goto(site + path);
    const credit = page.getByRole('link', { name: 'kk', exact: true });
    await expect(credit).toHaveAttribute('href', 'https://kranthikiran.com');
    await expect(credit).toHaveAttribute('target', '_blank');
    await expect(credit).toHaveAttribute('rel', /\bnoopener\b/);
    await credit.click({ trial: true });
    const header = page.locator('header.top, .VPNavBar');
    await expect(header.getByRole('link', { name: /Say No More/ })).not.toContainText('powered by');
    expect(await header.evaluate((el) => el.clientHeight)).toBeLessThanOrEqual(64);
  }
});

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
