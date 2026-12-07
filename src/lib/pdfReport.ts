import { PDFDocument, PDFFont, PDFPage, StandardFonts, rgb } from "pdf-lib";

export type ReportSection = { heading?: string; rows: [string, string][] };

export type Report = {
  title: string;
  subtitle: string;
  meta: string;
  sections: ReportSection[];
  footer?: string;
};

// The built-in PDF fonts only support basic Latin characters; anything else becomes "?".
const pdfSafe = (s: string) => s.replace(/[^\n\x20-\x7E -ÿ]/g, "?");

function wrap(text: string, font: PDFFont, size: number, maxWidth: number) {
  const lines: string[] = [];
  for (const para of pdfSafe(text).split("\n")) {
    let current = "";
    for (const rawWord of para.split(" ")) {
      // Break very long words (such as web links) so they never run off the page.
      const pieces: string[] = [];
      let word = rawWord;
      while (font.widthOfTextAtSize(word, size) > maxWidth && word.length > 1) {
        let cut = word.length - 1;
        while (cut > 1 && font.widthOfTextAtSize(word.slice(0, cut), size) > maxWidth) cut--;
        pieces.push(word.slice(0, cut));
        word = word.slice(cut);
      }
      pieces.push(word);

      for (const piece of pieces) {
        const test = current ? `${current} ${piece}` : piece;
        if (font.widthOfTextAtSize(test, size) <= maxWidth) {
          current = test;
        } else {
          if (current) lines.push(current);
          current = piece;
        }
      }
    }
    lines.push(current);
  }
  return lines;
}

export async function buildReportPdf(r: Report): Promise<Buffer> {
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);

  const W = 612;
  const H = 792;
  const M = 54;
  const maxW = W - M * 2;
  const ink = rgb(0.07, 0.07, 0.07);
  const gray = rgb(0.45, 0.45, 0.45);
  const burnt = rgb(0.85, 0.33, 0.12);

  let page: PDFPage = pdf.addPage([W, H]);
  let y = H - M;

  const ensure = (height: number) => {
    if (y - height < M) {
      page = pdf.addPage([W, H]);
      y = H - M;
    }
  };

  const draw = (txt: string, f: PDFFont, size: number, color = ink) => {
    for (const line of wrap(txt, f, size, maxW)) {
      ensure(size * 1.4);
      page.drawText(line, { x: M, y: y - size, size, font: f, color });
      y -= size * 1.4;
    }
  };

  draw(r.title, bold, 22, burnt);
  draw(r.subtitle, font, 13);
  draw(r.meta, font, 10, gray);
  y -= 14;

  for (const section of r.sections) {
    if (section.heading) {
      ensure(70);
      y -= 8;
      draw(section.heading, bold, 13, burnt);
      page.drawLine({
        start: { x: M, y: y + 2 },
        end: { x: W - M, y: y + 2 },
        thickness: 0.75,
        color: rgb(0.85, 0.85, 0.85),
      });
      y -= 8;
    }
    for (const [label, value] of section.rows) {
      ensure(40);
      draw(label.length <= 70 ? label.toUpperCase() : label, bold, 8, gray);
      draw(value || "-", font, 11);
      y -= 6;
    }
  }

  if (r.footer) {
    y -= 8;
    draw(r.footer, font, 9, gray);
  }

  const pages = pdf.getPages();
  pages.forEach((p, i) => {
    p.drawText(`Crestmont Foundation  |  Page ${i + 1} of ${pages.length}`, {
      x: M,
      y: 28,
      size: 8,
      font,
      color: gray,
    });
  });

  return Buffer.from(await pdf.save());
}
