import { expect, test } from '@playwright/test';
import { importPdfs } from './helpers';

test('German is the default, even on an English system', async ({ page }) => {
  // the suite's browser locale is en-US
  await page.goto('./#/library');
  await expect(page.getByRole('heading', { name: 'Bibliothek' })).toBeVisible();
  await page.getByRole('link', { name: 'Einstellungen' }).click();
  await expect(page.getByRole('radio', { name: 'Deutsch' })).toHaveAttribute('aria-checked', 'true');
  // "Automatic" then follows the English system
  await page.getByRole('radio', { name: 'Automatisch' }).click();
  await expect(page.getByRole('heading', { name: 'Settings', exact: true })).toBeVisible();
});

test.describe('on a German system', () => {
test.use({ locale: 'de-DE' });

test('German: translated screens, reader and manual', async ({ page }) => {
  await page.goto('./#/library');
  await expect(page.getByRole('heading', { name: 'Bibliothek' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Setlisten' })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'de');

  await importPdfs(page, [{ name: 'Marsch', pages: 3 }]);
  await expect(page.getByText('1 Stück', { exact: true })).toBeVisible();

  // reader indicator and controls
  await page.getByRole('button', { name: 'Marsch', exact: true }).click();
  await expect(page.getByTestId('indicator')).toHaveText('S. 1 / 3');
  await page.keyboard.press('ArrowRight');
  await expect(page.getByTestId('indicator')).toHaveText('S. 2 / 3');
  const box = (await page.getByTestId('reader').boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expect(page.getByRole('button', { name: 'Anmerken' })).toBeVisible();
  await page.getByRole('button', { name: 'Anzeigeoptionen' }).click();
  await expect(page.getByRole('switch', { name: 'Halbseitiges Blättern' })).toBeVisible();
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');

  // settings with German key names
  await page.getByRole('link', { name: 'Einstellungen' }).click();
  await expect(page.getByRole('heading', { name: 'Blätterpedal & Tasten' })).toBeVisible();
  await expect(page.locator('.keycap', { hasText: 'Leertaste' })).toBeVisible();

  // German manual
  await page.getByRole('link', { name: 'Hilfe' }).click();
  await expect(page.getByRole('heading', { name: 'Benutzerhandbuch' })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Inhalt' }).getByRole('button')).toHaveCount(11);
  await page.getByTestId('help-search').fill('Segno');
  await expect(page.locator('.manual-section:not([hidden]) h2')).toHaveText('Sprungmarken');

  // switch to English and back
  await page.getByRole('link', { name: 'Einstellungen' }).click();
  await page.getByRole('radio', { name: 'English' }).click();
  await expect(page.getByRole('heading', { name: 'Settings', exact: true })).toBeVisible();
  await page.getByRole('radio', { name: 'Deutsch' }).click();
  await expect(page.getByRole('heading', { name: 'Einstellungen', exact: true })).toBeVisible();
});
});
