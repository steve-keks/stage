import { expect, test } from '@playwright/test';
import { freshApp, importPdfs } from './helpers';

test('folders: organise scores and add from a folder to a setlist', async ({ page }) => {
  await freshApp(page);
  await importPdfs(page, [{ name: 'Silent Night', pages: 1 }, { name: 'Jingle Bells', pages: 1 }, { name: 'Blues in F', pages: 1 }]);

  // create a folder and a subfolder
  await page.getByRole('button', { name: 'New folder' }).click();
  await page.getByLabel('Folder name').fill('Choir');
  await page.getByRole('button', { name: 'Create folder' }).click();
  await page.getByRole('button', { name: 'Open folder Choir' }).click();
  await page.getByRole('button', { name: 'New folder' }).click();
  await page.getByLabel('Folder name').fill('Christmas');
  await page.getByRole('button', { name: 'Create folder' }).click();
  await expect(page.getByTestId('folder-tile')).toHaveCount(1);

  // back to the root, move the two carols into Choir / Christmas
  await page.getByRole('navigation', { name: 'Folder path' }).getByRole('button', { name: 'Library' }).click();
  await page.getByRole('button', { name: 'Select', exact: true }).click();
  await page.getByTestId('score-card').filter({ hasText: 'Silent Night' }).click();
  await page.getByTestId('score-card').filter({ hasText: 'Jingle Bells' }).click();
  await page.getByRole('button', { name: 'Move to folder' }).click();
  const dlg = page.getByRole('dialog');
  await dlg.getByRole('listitem').filter({ hasText: 'Choir' }).click();
  await dlg.getByRole('listitem').filter({ hasText: 'Christmas' }).click();
  await dlg.getByRole('button', { name: 'Move into “Christmas”' }).click();

  await expect(page.getByTestId('score-card')).toHaveCount(1); // only Blues in F left at the root
  await expect(page.getByRole('button', { name: 'Open folder Choir' })).toContainText('2 scores');

  // a search from the root still finds scores inside folders
  await page.getByPlaceholder('Search title, composer, tags, key…').fill('jingle');
  await expect(page.getByTestId('score-card')).toHaveCount(1);
  await expect(page.getByTestId('score-card')).toContainText('Choir / Christmas');
  await page.getByPlaceholder('Search title, composer, tags, key…').fill('');

  // setlist: browse into the folder and add everything in it
  await page.getByRole('link', { name: 'Setlists' }).click();
  await page.getByLabel('New setlist name').fill('Advent');
  await page.getByRole('button', { name: 'Create setlist' }).click();
  const picker = page.getByRole('region', { name: 'Add from library' });
  await expect(picker.getByRole('button', { name: /Blues in F/ })).toBeVisible();
  await picker.getByRole('button', { name: 'Open folder Choir' }).click();
  await picker.getByRole('button', { name: 'Open folder Christmas' }).click();
  await picker.getByRole('button', { name: 'Add all 2' }).click();
  await expect(page.getByTestId('setlist-entry')).toHaveCount(2);
  await picker.getByRole('navigation', { name: 'Folder path' }).getByRole('button', { name: 'Library' }).click();
  await picker.getByRole('button', { name: /Blues in F/ }).click();
  await expect(page.getByTestId('setlist-entry')).toHaveCount(3);

  // deleting a folder keeps its scores (they move up)
  await page.getByRole('link', { name: 'Library' }).click();
  await page.getByRole('button', { name: 'Open folder Choir' }).click();
  await page.getByRole('button', { name: 'Folder options for Christmas' }).click();
  await page.getByRole('button', { name: 'Delete' }).click();
  await page.getByRole('button', { name: 'Delete folder' }).click();
  await expect(page.getByTestId('folder-tile')).toHaveCount(0);
  await expect(page.getByTestId('score-card')).toHaveCount(2);
});
