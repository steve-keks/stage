import { expect, type Page } from '@playwright/test';
import { makePdf } from '../fixtures/makePdf';

export async function importPdfs(page: Page, files: { name: string; pages: number }[]) {
  const payload = await Promise.all(files.map(async (f) => ({
    name: `${f.name}.pdf`, mimeType: 'application/pdf', buffer: Buffer.from(await makePdf(f.name, f.pages)),
  })));
  const before = await page.getByTestId('score-card').count();
  await page.getByTestId('pdf-input').setInputFiles(payload);
  await expect(page.getByTestId('score-card')).toHaveCount(before + files.length, { timeout: 20_000 });
}

/** Fresh app switched to English (German is the default; these specs use English labels). */
export async function freshApp(page: Page) {
  await page.goto('./#/settings');
  await page.getByRole('radio', { name: 'English' }).click();
  await page.goto('./#/library');
  await expect(page.getByRole('heading', { name: 'Library' })).toBeVisible();
}

export const indicator = (page: Page) => page.getByTestId('indicator');

/** Reveal the reader controls (center tap) unless they are already showing. */
export async function showControls(page: Page) {
  const btn = page.getByRole('button', { name: 'Display options' });
  if (await btn.isVisible()) return;
  const box = (await page.getByTestId('reader').boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expect(btn).toBeVisible();
}
