import { expect, test } from '@playwright/test';
import { freshApp } from './helpers';

test('user manual: opens from the top bar and F1, has contents and search', async ({ page }) => {
  await freshApp(page);
  await page.getByRole('link', { name: 'Help' }).click();
  await expect(page.getByRole('heading', { name: 'User manual' })).toBeVisible();

  const toc = page.getByRole('navigation', { name: 'Contents' });
  await expect(toc.getByRole('button')).toHaveCount(11);
  await expect(page.getByTestId('manual').locator('table').first()).toBeVisible();
  await expect(page.getByTestId('manual').locator('figure svg')).toBeVisible();

  // search narrows to matching sections
  await page.getByTestId('help-search').fill('segno');
  await expect(page.locator('.manual-section:not([hidden])')).toHaveCount(1);
  await expect(page.locator('.manual-section:not([hidden]) h2')).toHaveText('Jump links');
  await page.getByTestId('help-search').fill('xyzzy');
  await expect(page.getByText('Nothing in the manual matches')).toBeVisible();

  // contents jump clears the search and scrolls
  await toc.getByRole('button', { name: 'Backup and restore' }).click();
  await expect(page.locator('#help-backup-and-restore')).toBeInViewport();

  // F1 from anywhere
  await page.getByRole('link', { name: 'Library' }).click();
  await page.keyboard.press('F1');
  await expect(page.getByRole('heading', { name: 'User manual' })).toBeVisible();
});
