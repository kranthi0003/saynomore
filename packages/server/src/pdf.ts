/** Extracts visual text lines from a PDF statement with pdf.js. Runs entirely on this server. */
export async function pdfToLines(data: Uint8Array, password?: string): Promise<string[]> {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const doc = await pdfjs.getDocument({ data, password, isEvalSupported: false, disableFontFace: true, useSystemFonts: false }).promise;
  const lines: string[] = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const content = await page.getTextContent();
    const rows = new Map<number, { x: number; str: string; w: number }[]>();
    for (const item of content.items as { str: string; transform: number[]; width: number }[]) {
      if (!item.str?.trim()) continue;
      const y = Math.round(item.transform[5] / 2) * 2;
      const x = item.transform[4];
      rows.set(y, [...(rows.get(y) ?? []), { x, str: item.str, w: item.width }]);
    }
    for (const y of [...rows.keys()].sort((a, b) => b - a)) {
      const parts = rows.get(y)!.sort((a, b) => a.x - b.x);
      let line = '';
      let end = -Infinity;
      for (const part of parts) {
        line += line && part.x - end > 2 ? '  ' + part.str : part.str;
        end = part.x + part.w;
      }
      lines.push(line.trim());
    }
  }
  await doc.destroy();
  return lines;
}
