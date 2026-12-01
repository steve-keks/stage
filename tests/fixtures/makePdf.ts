// Generates simple multi-page test PDFs (no binary fixtures in the repo).
import { PDFDocument, rgb, StandardFonts } from 'pdf-lib';

export async function makePdf(title: string, pages: number, landscape = false): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const [w, h] = landscape ? [842, 595] : [595, 842];
  for (let i = 0; i < pages; i++) {
    const page = pdf.addPage([w, h]);
    page.drawText(title, { x: 60, y: h - 100, size: 32, font });
    page.drawText(`Page ${i + 1} of ${pages}`, { x: 60, y: h - 150, size: 22, font });
    for (let s = 0; s < 6; s++) {
      const top = h - 230 - s * 100;
      for (let l = 0; l < 5; l++) {
        page.drawLine({ start: { x: 60, y: top - l * 9 }, end: { x: w - 60, y: top - l * 9 }, thickness: 1, color: rgb(0, 0, 0) });
      }
      page.drawText(`System ${s + 1}`, { x: 64, y: top + 8, size: 10, font });
    }
  }
  return pdf.save();
}
