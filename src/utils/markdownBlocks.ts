/**
 * Tiny, dependency-free Markdown parser used by the export features (PDF and Word).
 * It turns Gemini's Markdown (headings, **bold**, bullet lists...) into plain blocks
 * so that exported files read like a document instead of showing raw symbols.
 */

export interface InlineRun {
  text: string;
  bold?: boolean;
  italic?: boolean;
  code?: boolean;
}

export type MarkdownBlock =
  | { type: 'heading'; level: 1 | 2 | 3; inline: InlineRun[] }
  | { type: 'paragraph'; inline: InlineRun[] }
  | { type: 'list-item'; marker: string; depth: number; inline: InlineRun[] }
  | { type: 'quote'; inline: InlineRun[] }
  | { type: 'rule' }
  | { type: 'code'; text: string };

const INLINE_PATTERN =
  /(\*\*\*[^*\n]+?\*\*\*|\*\*[^*\n]+?\*\*|__[^_\n]+?__|`[^`\n]+?`|\*[^*\s][^*\n]*?\*|(?<![A-Za-z0-9])_[^_\s][^_\n]*?_(?![A-Za-z0-9]))/g;

export function parseInline(raw: string): InlineRun[] {
  // [label](url) -> label (url)
  const text = raw.replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '$1 ($2)');
  const runs: InlineRun[] = [];
  let last = 0;
  let m: RegExpExecArray | null;
  INLINE_PATTERN.lastIndex = 0;
  while ((m = INLINE_PATTERN.exec(text)) !== null) {
    if (m.index > last) runs.push({ text: text.slice(last, m.index) });
    const tok = m[0];
    if (tok.startsWith('***')) runs.push({ text: tok.slice(3, -3), bold: true, italic: true });
    else if (tok.startsWith('**') || tok.startsWith('__')) runs.push({ text: tok.slice(2, -2), bold: true });
    else if (tok.startsWith('`')) runs.push({ text: tok.slice(1, -1), code: true });
    else runs.push({ text: tok.slice(1, -1), italic: true });
    last = m.index + tok.length;
  }
  if (last < text.length) runs.push({ text: text.slice(last) });
  return runs.filter((r) => r.text.length > 0);
}

export function parseMarkdown(source: string): MarkdownBlock[] {
  const lines = String(source || '').replace(/\r\n?/g, '\n').split('\n');
  const blocks: MarkdownBlock[] = [];
  let para: string[] = [];
  let inCode = false;
  let code: string[] = [];

  const flushPara = () => {
    if (para.length) {
      blocks.push({ type: 'paragraph', inline: parseInline(para.join('\n')) });
      para = [];
    }
  };

  for (const line of lines) {
    if (/^\s*```/.test(line)) {
      if (inCode) {
        blocks.push({ type: 'code', text: code.join('\n') });
        code = [];
        inCode = false;
      } else {
        flushPara();
        inCode = true;
      }
      continue;
    }
    if (inCode) {
      code.push(line);
      continue;
    }

    if (/^\s*$/.test(line)) {
      flushPara();
      continue;
    }
    if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(line)) {
      flushPara();
      blocks.push({ type: 'rule' });
      continue;
    }
    const heading = line.match(/^\s{0,3}(#{1,6})\s+(.*?)\s*#*\s*$/);
    if (heading) {
      flushPara();
      const level = Math.min(heading[1].length, 3) as 1 | 2 | 3;
      blocks.push({ type: 'heading', level, inline: parseInline(heading[2]) });
      continue;
    }
    const bullet = line.match(/^(\s*)[-*+\u2022]\s+(.*)$/);
    if (bullet) {
      flushPara();
      blocks.push({
        type: 'list-item',
        marker: '\u2022',
        depth: Math.min(Math.floor(bullet[1].length / 2), 3),
        inline: parseInline(bullet[2]),
      });
      continue;
    }
    const numbered = line.match(/^(\s*)(\d+)[.)]\s+(.*)$/);
    if (numbered) {
      flushPara();
      blocks.push({
        type: 'list-item',
        marker: `${numbered[2]}.`,
        depth: Math.min(Math.floor(numbered[1].length / 2), 3),
        inline: parseInline(numbered[3]),
      });
      continue;
    }
    const quote = line.match(/^\s*>\s?(.*)$/);
    if (quote) {
      flushPara();
      blocks.push({ type: 'quote', inline: parseInline(quote[1]) });
      continue;
    }
    // Markdown tables: drop the separator row, show other rows as "a  |  b  |  c"
    if (/^\s*\|.*\|\s*$/.test(line)) {
      if (/^[\s|:-]+$/.test(line)) continue;
      para.push(line.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim()).join('   |   '));
      continue;
    }
    para.push(line);
  }
  if (inCode && code.length) blocks.push({ type: 'code', text: code.join('\n') });
  flushPara();
  return blocks;
}
