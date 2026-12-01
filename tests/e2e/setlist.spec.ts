import { expect, test } from '@playwright/test';
import { freshApp, importPdfs, indicator, showControls } from './helpers';

test('M4: build a setlist and play it continuously across pieces', async ({ page }) => {
  await freshApp(page);
  await importPdfs(page, [{ name: 'Opener', pages: 2 }, { name: 'Closer', pages: 1 }]);

  await page.getByRole('link', { name: 'Setlists' }).click();
  await page.getByLabel('New setlist name').fill('Spring concert');
  await page.getByRole('button', { name: 'Create setlist' }).click();

  const picker = page.getByRole('region', { name: 'Add from library' });
  await picker.getByRole('button', { name: /Opener/ }).click();
  await picker.getByRole('button', { name: /Closer/ }).click();
  await picker.getByRole('button', { name: /Opener/ }).click(); // same score twice
  await expect(page.getByTestId('setlist-entry')).toHaveCount(3);

  // note on entry 2, remove the duplicate
  await page.getByTestId('setlist-entry').nth(1).getByRole('button', { name: 'Start page and note' }).click();
  await page.getByTestId('setlist-entry').nth(1).getByLabel('Entry note').fill('capo 2');
  await page.getByTestId('setlist-entry').nth(2).getByRole('button', { name: 'Remove from setlist' }).click();
  await expect(page.getByTestId('setlist-entry')).toHaveCount(2);

  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await expect(indicator(page)).toHaveText('1/2 · p. 1 / 2');
  await page.keyboard.press('ArrowRight');
  await expect(indicator(page)).toHaveText('1/2 · p. 2 / 2');
  await page.keyboard.press('ArrowRight');
  await expect(indicator(page)).toHaveText('2/2 · p. 1 / 1 · capo 2');
  await page.keyboard.press('ArrowLeft');
  await expect(indicator(page)).toHaveText('1/2 · p. 2 / 2');

  // jump overlay
  await showControls(page);
  await page.getByRole('button', { name: '1/2' }).click();
  await page.getByRole('dialog', { name: 'Setlist' }).getByRole('button', { name: /Closer/ }).click();
  await expect(indicator(page)).toHaveText('2/2 · p. 1 / 1 · capo 2');

  // duplicate setlist
  await page.keyboard.press('Escape');
  await page.getByRole('link', { name: 'Setlists' }).click();
  await page.getByRole('button', { name: 'Duplicate Spring concert' }).click();
  await expect(page.getByTestId('setlist-card')).toHaveCount(2);
});
