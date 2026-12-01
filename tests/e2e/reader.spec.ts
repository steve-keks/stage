import { expect, test } from '@playwright/test';
import { freshApp, importPdfs, indicator, showControls } from './helpers';

test('M1/M3: page turning with keys and tap zones, display modes', async ({ page }) => {
  await freshApp(page);
  await importPdfs(page, [{ name: 'Libertango', pages: 4 }]);
  await page.getByRole('button', { name: 'Libertango', exact: true }).click();
  await expect(page.getByTestId('reader')).toBeVisible();
  await expect(indicator(page)).toHaveText('p. 1 / 4');

  await page.keyboard.press('ArrowRight');
  await expect(indicator(page)).toHaveText('p. 2 / 4');
  await page.keyboard.press('PageDown');
  await expect(indicator(page)).toHaveText('p. 3 / 4');
  await page.keyboard.press('ArrowLeft');
  await expect(indicator(page)).toHaveText('p. 2 / 4');

  // tap the right third / left third
  const box = (await page.getByTestId('reader').boundingBox())!;
  await page.mouse.click(box.x + box.width * 0.9, box.y + box.height / 2);
  await expect(indicator(page)).toHaveText('p. 3 / 4');
  await page.mouse.click(box.x + box.width * 0.1, box.y + box.height / 2);
  await expect(indicator(page)).toHaveText('p. 2 / 4');

  // center tap reveals controls -> display options: two pages
  await showControls(page);
  await page.getByRole('button', { name: 'Display options' }).click();
  await page.getByRole('radio', { name: 'Two pages' }).click();
  await expect(page.getByTestId('reader')).toHaveAttribute('data-mode', 'spread');
  await expect(indicator(page)).toHaveText('p. 1–2 / 4');

  // half-page turns
  await page.getByRole('radio', { name: 'Single' }).click();
  await page.getByRole('switch', { name: 'Half-page turns' }).check();
  await expect(page.getByTestId('reader')).toHaveAttribute('data-mode', 'half');
  await page.keyboard.press('Escape'); // close panel
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('.half-divider')).toBeVisible();
  await expect(indicator(page)).toHaveText('p. 1–2 / 4'); // top half already shows page 2
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('.half-divider')).toHaveCount(0);
  await expect(indicator(page)).toHaveText('p. 2 / 4');

  // night mode
  await showControls(page);
  await page.getByRole('button', { name: 'Display options' }).click();
  await page.getByRole('radio', { name: 'Inverted' }).click();
  await expect(page.getByTestId('reader')).toHaveClass(/night-invert/);

  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('heading', { name: 'Library' })).toBeVisible();
});

test('M3: scroll mode turns by screen and the crop editor persists margins', async ({ page }) => {
  await freshApp(page);
  await importPdfs(page, [{ name: 'Scrolly', pages: 3 }]);
  await page.getByRole('button', { name: 'Scrolly', exact: true }).click();
  await showControls(page);
  await page.getByRole('button', { name: 'Display options' }).click();
  await page.getByRole('radio', { name: 'Scroll' }).click();
  await expect(page.getByTestId('reader')).toHaveAttribute('data-mode', 'scroll');
  await page.keyboard.press('Escape');
  await page.keyboard.press('PageDown');
  await page.keyboard.press('PageDown');
  await expect(indicator(page)).not.toHaveText('p. 1 / 3');

  // annotating always uses the single-page layout
  await showControls(page);
  await page.getByRole('button', { name: 'Annotate' }).click();
  await page.getByRole('button', { name: 'Crop margins' }).click();
  const handle = page.getByLabel('Top margin');
  const hb = (await handle.boundingBox())!;
  await page.mouse.move(hb.x + hb.width / 2, hb.y + hb.height / 2);
  await page.mouse.down();
  await page.mouse.move(hb.x + hb.width / 2, hb.y + hb.height / 2 + 80, { steps: 5 });
  await page.mouse.up();
  await page.getByRole('button', { name: 'Apply to all pages' }).click();
  const top = await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((r) => { const q = indexedDB.open('stage'); q.onsuccess = () => r(q.result); });
    const scores = await new Promise<any[]>((r) => { const g = db.transaction('scores').objectStore('scores').getAll(); g.onsuccess = () => r(g.result); });
    return scores.find((s) => s.title === 'Scrolly').crop.all.top;
  });
  expect(top).toBeGreaterThan(0.05);
});
