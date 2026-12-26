import { expect, test } from '@playwright/test';
import { sampleStatementUS } from '../packages/core/src/demo';

// Runs against a FRESH self-hosted instance: APP_URL=http://127.0.0.1:8080 npx playwright test e2e/app.spec.ts
const appUrl = process.env.APP_URL;
test.skip(!appUrl, 'Set APP_URL to a fresh self-hosted instance to run this spec.');

test('self-hosted: set password, import a statement, decide and export', async ({ page }) => {
  await page.goto(appUrl!);
  await expect(page.getByRole('heading', { name: /Lock it down first/ })).toBeVisible();
  await page.fill('#password', 'a very good password');
  await page.fill('#password2', 'a very good password');
  await page.getByRole('button', { name: 'Create password' }).click();
  await expect(page.getByRole('heading', { name: 'No statements yet' })).toBeVisible();

  await page.getByRole('button', { name: /Import statements/ }).click();
  await page.locator('#file-input').setInputFiles({ name: 'chase.csv', mimeType: 'text/csv', buffer: Buffer.from(sampleStatementUS()) });
  await expect(page.locator('.result.ok')).toContainText('Chase credit card');

  await page.getByRole('button', { name: /See my leak report/ }).click();
  const nyt = page.locator('.sub').filter({ has: page.locator('h3', { hasText: 'The New York Times' }) });
  await expect(nyt).toContainText('Price went up');
  await nyt.getByRole('button', { name: /Cancel$/ }).click();
  await expect(page.locator('.plan')).toContainText('Cancel The New York Times');

  // Decisions persist on the server.
  await page.reload();
  await expect(page.locator('.plan')).toContainText('Cancel The New York Times');
  const csv = page.waitForEvent('download');
  await page.getByRole('button', { name: /CSV/ }).click();
  expect((await csv).suggestedFilename()).toBe('saynomore-report.csv');
});
