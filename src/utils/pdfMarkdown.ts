import { parseMarkdown, InlineRun } from './markdownBlocks';

const LEFT = 50;
const RIGHT = 545;

/**
 * PDFKit's built-in fonts only cover Latin text. Replace what they can't draw so the
 * PDF never contains garbled glyphs (emoji are dropped, other symbols become "?").
 */
export function toPdfSafe(text: string): string {
  return String(text || '')
    .replace(/[\u2192\u21D2]/g, '->')
    .replace(/[\u2190\u21D0]/g, '<-')
    .replace(/[\u2713\u2714]/g, 'v')
    .replace(/[\uD800-\uDBFF][\uDC00-\uDFFF]/g, '')
    .replace(/[\u200B-\u200F\uFE0E\uFE0F]/g, '')
    .replace(/[^\u0009\u000A\u0020-\u007E\u00A0-\u00FF\u2013\u2014\u2018\u2019\u201C\u201D\u2022\u2026\u20AC]/g, '?');
}

function fontFor(run: InlineRun, forceBold = false): string {
  if (run.code) return 'Courier';
  const bold = forceBold || run.bold;
  if (bold && run.italic) return 'Helvetica-BoldOblique';
  if (bold) return 'Helvetica-Bold';
  if (run.italic) return 'Helvetica-Oblique';
  return 'Helvetica';
}

function writeRuns(
  doc: PDFKit.PDFDocument,
  runs: InlineRun[],
  x: number,
  y: number,
  width: number,
  size: number,
  color: string,
  forceBold = false
) {
  if (runs.length === 0) return;
  runs.forEach((run, i) => {
    const last = i === runs.length - 1;
    doc.font(fontFor(run, forceBold)).fontSize(run.code ? size - 0.5 : size).fillColor(color);
    if (i === 0) {
      doc.text(run.text, x, y, { width, lineGap: 2, continued: !last });
    } else {
      doc.text(run.text, { continued: !last, lineGap: 2 });
    }
  });
}

/**
 * Renders Gemini's Markdown into the PDF as readable formatted text
 * (headings, bold/italic, bullet and numbered lists, quotes) instead of raw symbols.
 */
export function renderMarkdownToPdf(
  doc: PDFKit.PDFDocument,
  source: string,
  opts: { x?: number; size?: number; color?: string } = {}
) {
  const baseX = opts.x ?? 64;
  const size = opts.size ?? 9.5;
  const color = opts.color ?? '#222222';
  const blocks = parseMarkdown(toPdfSafe(source));
  const headingSizes: Record<number, number> = { 1: 13, 2: 11.5, 3: 10.5 };

  for (const block of blocks) {
    if (doc.y > 760) doc.addPage();

    switch (block.type) {
      case 'heading':
        doc.moveDown(0.3);
        writeRuns(doc, block.inline, baseX, doc.y, RIGHT - baseX, headingSizes[block.level], '#1A1A1A', true);
        doc.moveDown(0.25);
        break;

      case 'paragraph':
        writeRuns(doc, block.inline, baseX, doc.y, RIGHT - baseX, size, color);
        doc.moveDown(0.4);
        break;

      case 'list-item': {
        const markerX = baseX + 4 + block.depth * 14;
        const textX = markerX + 14;
        const y = doc.y;
        doc.font('Helvetica').fontSize(size).fillColor(color).text(block.marker, markerX, y, {
          width: 14,
          lineBreak: false,
        });
        writeRuns(doc, block.inline, textX, y, RIGHT - textX, size, color);
        doc.moveDown(0.2);
        break;
      }

      case 'quote':
        writeRuns(
          doc,
          block.inline.map((r) => ({ ...r, italic: true })),
          baseX + 14,
          doc.y,
          RIGHT - baseX - 14,
          size,
          '#555555'
        );
        doc.moveDown(0.4);
        break;

      case 'rule':
        doc.strokeColor('#DDDDDD').lineWidth(0.5).moveTo(baseX, doc.y + 2).lineTo(RIGHT, doc.y + 2).stroke();
        doc.moveDown(0.6);
        break;

      case 'code':
        doc.font('Courier').fontSize(size - 1).fillColor('#333333').text(block.text, baseX + 10, doc.y, {
          width: RIGHT - baseX - 10,
          lineGap: 1,
        });
        doc.moveDown(0.4);
        break;
    }
    doc.x = LEFT;
  }
}
