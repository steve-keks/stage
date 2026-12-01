import { expect, test } from '@playwright/test';
import { unzipSync, strFromU8 } from 'fflate';
import fs from 'node:fs';
import { freshApp, importPdfs, indicator } from './helpers';

test('M7: pedal learn mode maps a new key that then turns pages', async ({ page }) => {
  await freshApp(page);
  await importPdfs(page, [{ name: 'Pedal', pages: 3 }]);
  await page.getByRole('link', { name: 'Settings' }).click();
  const nextRow = page.locator('.setting', { hasText: 'Next page' });
  await nextRow.getByRole('button', { name: 'Learn' }).click();
  await expect(page.getByText('Press your pedal')).toBeVisible();
  await page.keyboard.press('b');
  await expect(nextRow.locator('.keycap', { hasText: 'B' })).toBeVisible();

  await page.getByRole('link', { name: 'Library' }).click();
  await page.getByRole('button', { name: 'Pedal', exact: true }).click();
  await expect(indicator(page)).toHaveText('p. 1 / 3');
  await page.keyboard.press('b');
  await expect(indicator(page)).toHaveText('p. 2 / 3');
});

test('M7: swipe and tap zones can be turned off', async ({ page }) => {
  await freshApp(page);
  await importPdfs(page, [{ name: 'Taps', pages: 3 }]);
  await page.getByRole('link', { name: 'Settings' }).click();
  await page.getByRole('switch', { name: 'Tap zones' }).uncheck();
  await page.getByRole('link', { name: 'Library' }).click();
  await page.getByRole('button', { name: 'Taps', exact: true }).click();
  const box = (await page.getByTestId('reader').boundingBox())!;
  await page.mouse.click(box.x + box.width * 0.9, box.y + box.height / 2);
  await expect(indicator(page)).toHaveText('p. 1 / 3');
});

test('M8: backup export contains PDFs + metadata and can be imported again', async ({ page }) => {
  await freshApp(page);
  await importPdfs(page, [{ name: 'Backed up', pages: 2 }]);
  await page.getByRole('link', { name: 'Settings' }).click();
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Export backup' }).click()]);
  const file = await download.path();
  const zip = unzipSync(new Uint8Array(fs.readFileSync(file!)));
  const manifest = JSON.parse(strFromU8(zip['manifest.json']));
  expect(manifest.format).toBe('stage-backup');
  expect(manifest.scores[0].title).toBe('Backed up');
  expect(Object.keys(zip).some((k) => k.startsWith('pdfs/'))).toBe(true);

  // wipe by importing with "Replace": first delete the score, then restore
  await page.getByRole('link', { name: 'Library' }).click();
  await page.getByRole('button', { name: 'Edit details of Backed up' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();
  await page.getByRole('dialog').last().getByRole('button', { name: 'Delete' }).click();
  await expect(page.getByText('Your library is empty')).toBeVisible();
  await page.getByTestId('backup-input').setInputFiles(file!);
  await page.getByRole('dialog').getByRole('button', { name: 'Merge instead' }).click();
  await expect(page.getByTestId('score-card')).toHaveCount(1);
});

test('M1/M8: works offline after the first load', async ({ page, context }) => {
  await freshApp(page);
  await importPdfs(page, [{ name: 'Offline', pages: 2 }]);
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await page.reload(); // now controlled by the service worker
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    // wait until precaching finished
    for (let i = 0; i < 100 && !navigator.serviceWorker.controller; i++) await new Promise((r) => setTimeout(r, 100));
  });
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('button', { name: 'Offline', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Offline', exact: true }).click();
  await expect(indicator(page)).toHaveText('p. 1 / 2');
  // the page is actually rendered by pdf.js (worker, fonts) from the offline cache
  await expect.poll(() => page.locator('canvas.pdf').first().evaluate((c: HTMLCanvasElement) => c.width), { timeout: 10_000 }).toBeGreaterThan(300);
  await context.setOffline(false);
});
