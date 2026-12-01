import { expect, test, type Page } from '@playwright/test';
import { freshApp, importPdfs, indicator, showControls } from './helpers';

async function openAnnotate(page: Page, name: string) {
  await page.getByRole('button', { name, exact: true }).click();
  await showControls(page);
  await page.getByRole('button', { name: 'Annotate' }).click();
  await expect(page.getByRole('toolbar', { name: 'Annotation tools' })).toBeVisible();
  // the overlay accepts input once the default layer exists
  await expect(page.getByTestId('page-overlay').first()).toHaveCSS('pointer-events', 'auto');
}

const overlayBox = async (page: Page) => (await page.getByTestId('page-overlay').first().boundingBox())!;

test('M5: draw, stamp, undo/redo, layers; annotations persist and are read-only in performance mode', async ({ page }) => {
  await freshApp(page);
  await importPdfs(page, [{ name: 'Etude', pages: 2 }]);
  await openAnnotate(page, 'Etude');

  const ob = await overlayBox(page);
  await page.mouse.move(ob.x + ob.width * 0.3, ob.y + ob.height * 0.4);
  await page.mouse.down();
  await page.mouse.move(ob.x + ob.width * 0.6, ob.y + ob.height * 0.45, { steps: 8 });
  await page.mouse.up();
  await expect(page.getByTestId('page-overlay').first().locator('path')).toHaveCount(1);

  // stamp
  await page.getByRole('button', { name: 'Stamps' }).click();
  await page.getByRole('button', { name: 'Stamp fermata' }).click();
  await page.mouse.click(ob.x + ob.width * 0.5, ob.y + ob.height * 0.2);
  await expect(page.getByTestId('page-overlay').first().locator('circle')).toHaveCount(1);

  // undo / redo
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByTestId('page-overlay').first().locator('circle')).toHaveCount(0);
  await page.getByRole('button', { name: 'Redo' }).click();
  await expect(page.getByTestId('page-overlay').first().locator('circle')).toHaveCount(1);

  // second layer, hide it
  await page.getByRole('button', { name: 'Layers' }).click();
  await page.getByPlaceholder('New layer, e.g. Fingerings').fill('Teacher');
  await page.getByRole('dialog', { name: 'Layers' }).getByRole('button', { name: 'Add' }).click();
  await page.getByRole('button', { name: 'Pen' }).click();
  await page.mouse.move(ob.x + ob.width * 0.3, ob.y + ob.height * 0.7);
  await page.mouse.down();
  await page.mouse.move(ob.x + ob.width * 0.7, ob.y + ob.height * 0.7, { steps: 6 });
  await page.mouse.up();
  await expect(page.getByTestId('page-overlay').first().locator('path')).toHaveCount(3);
  await page.getByRole('button', { name: 'Hide Teacher' }).click();
  await expect(page.getByTestId('page-overlay').first().locator('path')).toHaveCount(2);

  await page.getByRole('button', { name: 'Done' }).click();

  // performance mode: overlay does not take input, a tap turns the page
  await page.reload();
  await expect(page.getByTestId('page-overlay').first().locator('circle')).toHaveCount(1);
  await expect(page.getByTestId('page-overlay').first()).toHaveCSS('pointer-events', 'none');
  const ob2 = await overlayBox(page);
  await page.mouse.click(ob2.x + ob2.width * 0.95, ob2.y + ob2.height * 0.5);
  await expect(indicator(page)).toHaveText('p. 2 / 2');
});

test('M6: jump link with return stack', async ({ page }) => {
  await freshApp(page);
  await importPdfs(page, [{ name: 'Repeat', pages: 3 }]);
  await openAnnotate(page, 'Repeat');

  // go to page 3, draw the source hotspot there
  await page.getByRole('button', { name: 'Next page' }).click();
  await page.getByRole('button', { name: 'Next page' }).click();
  await page.getByRole('button', { name: 'Jump link' }).click();
  let ob = await overlayBox(page);
  await page.mouse.move(ob.x + ob.width * 0.4, ob.y + ob.height * 0.5);
  await page.mouse.down();
  await page.mouse.move(ob.x + ob.width * 0.6, ob.y + ob.height * 0.6, { steps: 5 });
  await page.mouse.up();
  await expect(page.getByRole('status').filter({ hasText: 'turn to the destination' })).toBeVisible();

  // destination: page 1, near the top
  await page.getByRole('button', { name: 'Previous page' }).click();
  await page.getByRole('button', { name: 'Previous page' }).click();
  ob = await overlayBox(page);
  await page.mouse.click(ob.x + ob.width * 0.5, ob.y + ob.height * 0.25);
  await page.getByRole('button', { name: 'Done' }).click();

  // performance mode
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expect(indicator(page)).toHaveText('p. 3 / 3');
  await page.locator('[data-link-id]').first().click();
  await expect(indicator(page)).toHaveText('p. 1 / 3');
  await page.getByRole('button', { name: /Return/ }).click();
  await expect(indicator(page)).toHaveText('p. 3 / 3');
  await expect(page.getByRole('button', { name: /Return/ })).toHaveCount(0);
});
