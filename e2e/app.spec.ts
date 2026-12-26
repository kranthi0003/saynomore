import { expect, test } from '@playwright/test';
import { sampleStatementUS } from '../packages/core/src/demo';
import { createRequire } from 'node:module';

const { version } = createRequire(import.meta.url)('../package.json');

// Runs against a FRESH self-hosted instance: APP_URL=http://127.0.0.1:8080 npx playwright test e2e/app.spec.ts
const appUrl = process.env.APP_URL;
test.skip(!appUrl, 'Set APP_URL to a fresh self-hosted instance to run this spec.');

test('self-hosted: set password, import a statement, decide and export', async ({ page }) => {
  await page.goto(appUrl!);
  await expect(page.locator('link[rel=canonical], meta[property^="og:"]')).toHaveCount(0);
  for (const path of ['/health', '/api/health']) {
    const response = await page.request.get(new URL(path, appUrl!).href);
    expect(await response.json()).toEqual({ ok: true, version });
  }
  await expect(page.getByRole('heading', { name: 'Create a password' })).toBeVisible();
  const credit = page.getByRole('link', { name: 'kk', exact: true });
  await expect(credit).toBeVisible();
  await page.fill('#password', 'a very good password');
  await page.fill('#password2', 'a very good password');
  await page.getByRole('button', { name: 'Create password' }).click();
  await expect(page.getByRole('heading', { name: 'No statements yet' })).toBeVisible();
  await expect(page.getByRole('banner').getByRole('link', { name: 'kk' })).toHaveAttribute('href', 'https://kranthikiran.com');

  await page.getByRole('button', { name: /Import statements/ }).click();
  await page.locator('#file-input').setInputFiles({ name: 'chase.csv', mimeType: 'text/csv', buffer: Buffer.from(sampleStatementUS()) });
  await expect(page.locator('.result.ok')).toContainText('Chase credit card');

  await page.getByRole('button', { name: /Review subscriptions/ }).click();
  await expect(page.getByRole('contentinfo')).toContainText(`v${version}`);
  await expect(page.getByRole('heading', { name: 'Your subscriptions' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Monthly estimate' })).toBeVisible();
  await expect(page.getByRole('radiogroup', { name: 'Subscription charges by month' })).toBeVisible();
  const nyt = page.getByRole('button', { name: /The New York Times/ });
  await expect(nyt).toContainText('Price went up');
  await nyt.click();
  await page.route('**/api/subscriptions/*', (route) => route.fulfill({ status: 503, json: { error: 'Unable to save' } }), { times: 1 });
  const cancel = page.getByRole('button', { name: 'Plan to cancel' });
  await cancel.click();
  await expect(page.getByRole('alert')).toHaveText('Unable to save');
  await cancel.click();
  await page.getByRole('button', { name: /My plan/ }).click();
  await expect(page.getByText('Cancel The New York Times')).toBeVisible();
  const done = page.getByRole('checkbox', { name: /Mark The New York Times as done/ });
  await done.check();
  await expect(done).toBeEnabled();

  // Decisions persist on the server.
  await page.reload();
  await expect(nyt).toHaveCount(0);
  await page.getByRole('button', { name: /My plan/ }).click();
  await expect(done).toBeChecked();
  await page.getByText('Report details and exports').click();
  const csv = page.waitForEvent('download');
  await page.getByRole('button', { name: /CSV/ }).click();
  expect((await csv).suggestedFilename()).toBe('saynomore-report.csv');
});
