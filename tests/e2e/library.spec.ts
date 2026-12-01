import { expect, test } from '@playwright/test';
import { freshApp, importPdfs } from './helpers';

test('M1/M2: import PDFs, edit metadata, search and filter by tag', async ({ page }) => {
  await freshApp(page);
  await importPdfs(page, [{ name: 'Radetzky_Marsch', pages: 3 }, { name: 'Amazing Grace', pages: 1 }]);
  await expect(page.getByRole('button', { name: 'Radetzky Marsch', exact: true })).toBeVisible();

  // metadata
  await page.getByRole('button', { name: 'Edit details of Radetzky Marsch' }).click();
  await page.getByLabel('Composer').fill('Johann Strauss');
  await page.getByLabel('Key').fill('D');
  await page.getByLabel('Tags (comma separated)').fill('march, gig');
  await page.getByRole('button', { name: 'Save' }).click();

  // search across composer
  await page.getByPlaceholder('Search title, composer, tags, key…').fill('strauss');
  await expect(page.getByTestId('score-card')).toHaveCount(1);
  await page.getByPlaceholder('Search title, composer, tags, key…').fill('');
  await expect(page.getByTestId('score-card')).toHaveCount(2);

  // filter chip
  await page.getByRole('button', { name: /^gig/ }).click();
  await expect(page.getByTestId('score-card')).toHaveCount(1);

  // list view + persisted after reload
  await page.getByTitle('List').click();
  await expect(page.locator('.score-row')).toHaveCount(1); // list view (gig filter still on) once the setting is saved
  await page.reload();
  await expect(page.locator('.score-row')).toHaveCount(2);
});

test('M2: bulk edit and delete with confirmation', async ({ page }) => {
  await freshApp(page);
  await importPdfs(page, [{ name: 'One', pages: 1 }, { name: 'Two', pages: 1 }, { name: 'Three', pages: 1 }]);
  await page.getByRole('button', { name: 'Select' }).click();
  await page.getByTestId('score-card').nth(0).click();
  await page.getByTestId('score-card').nth(1).click();
  await page.getByRole('toolbar', { name: 'Selection' }).getByRole('button', { name: 'Edit' }).click();
  await page.getByLabel('Genre').fill('Polka');
  await page.getByRole('button', { name: 'Apply' }).click();
  await expect(page.getByRole('button', { name: /^Polka/ })).toBeVisible();

  await page.getByRole('button', { name: 'Select' }).click();
  await page.getByTestId('score-card').nth(0).click();
  await page.getByRole('toolbar', { name: 'Selection' }).getByRole('button', { name: 'Delete' }).click();
  await expect(page.getByRole('dialog')).toContainText('cannot be undone');
  await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();
  await expect(page.getByTestId('score-card')).toHaveCount(2);
});
