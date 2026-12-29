import { JournalInteraction } from '../types';
import { parseMarkdown, InlineRun } from './markdownBlocks';
import { auth } from '../firebase';

export interface ExportProgress {
  status: 'idle' | 'exporting' | 'success' | 'error';
  format?: 'pdf' | 'txt';
  error?: string;
}

/**
 * Client-Side Text Fallback generator in case of network interruption
 */
function generateClientText(entries: JournalInteraction[], userIdentifier: string): string {
  let output = '';
  output += '================================================================================\n';
  output += '                      GEMINI REFLECTIVE JOURNAL ARCHIVE                         \n';
  output += '================================================================================\n';
  output += `Exported: ${new Date().toUTCString()}\n`;
  output += `User:     ${userIdentifier}\n`;
  output += `Entries:  ${entries.length}\n`;
  output += '================================================================================\n\n';

  if (entries.length === 0) {
    output += 'No reflections found in this journal.\n';
  } else {
    entries.forEach((entry, index) => {
      const title = entry.title || 'Untitled Reflection';
      const mode = (entry.mode || 'reflect').toUpperCase();
      const dateStr = entry.createdAt ? new Date(entry.createdAt).toUTCString() : 'Unknown';
      const tags = Array.isArray(entry.tags) ? entry.tags.filter(Boolean) : [];
      const tagsLine = tags.length > 0 ? `  |  Tags: ${tags.map((t) => '#' + t).join(', ')}` : '';

      output += `--------------------------------------------------------------------------------\n`;
      output += `ENTRY ${index + 1} OF ${entries.length}: ${title}\n`;
      output += `Mode: ${mode}  |  Date: ${dateStr}  |  Messages: ${entry.messages.length}${tagsLine}\n`;
      output += `--------------------------------------------------------------------------------\n\n`;

      entry.messages.forEach((msg) => {
        const role = msg.role === 'model' ? 'Gemini Assistant' : 'Journaler';
        output += `[${role}]:\n${msg.content}\n\n`;
      });

      output += '\n';
    });
  }

  output += '================================================================================\n';
  output += '                            END OF JOURNAL ARCHIVE                              \n';
  output += '================================================================================\n';

  return output;
}

function triggerDownload(blob: Blob, filename: string) {
  const url = window.URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  window.URL.revokeObjectURL(url);
  document.body.removeChild(anchor);
}

/**
 * Securely export journal history to PDF or TXT.
 * Derives user ID server-side via Firebase ID token and streams directly.
 */
export async function exportJournalHistory(
  entries: JournalInteraction[],
  format: 'pdf' | 'txt',
  userIdentifier: string
): Promise<void> {
  const token = await auth.getIdToken();
  const endpoint = format === 'pdf' ? '/api/export/pdf' : '/api/export/txt';
  const filename = `gemini-journal-history-${new Date().toISOString().slice(0, 10)}.${format}`;

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        entries: entries.slice(0, 200), // Enforce client-side cap aligned with backend resource limit
      }),
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.error || `Server responded with HTTP ${response.status}`);
    }

    const blob = await response.blob();
    triggerDownload(blob, filename);
  } catch (err: any) {
    console.warn(`Server ${format.toUpperCase()} export encountered an error, evaluating fallback:`, err);

    // If TXT export failed over network, use client fallback
    if (format === 'txt') {
      const textContent = generateClientText(entries, userIdentifier);
      const textBlob = new Blob([textContent], { type: 'text/plain;charset=utf-8' });
      triggerDownload(textBlob, filename);
      return;
    }

    throw new Error(err?.message || `Failed to export journal as ${format.toUpperCase()}`);
  }
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildEntryFilename(entry: JournalInteraction, extension: string): string {
  const safeTitle =
    (entry.title || 'reflection')
      .replace(/[^a-zA-Z0-9\-_ ]/g, '')
      .trim()
      .replace(/\s+/g, '-')
      .slice(0, 40) || 'reflection';
  const stamp = new Date(entry.createdAt || Date.now()).toISOString().slice(0, 10);
  return `${safeTitle}-${stamp}.${extension}`;
}

function runsToHtml(runs: InlineRun[]): string {
  return runs
    .map((r) => {
      let html = escapeHtml(r.text).replace(/\n/g, '<br/>');
      if (r.code) html = `<span style="font-family:Consolas,'Courier New',monospace;background:#F2F2F2;">${html}</span>`;
      if (r.bold) html = `<b>${html}</b>`;
      if (r.italic) html = `<i>${html}</i>`;
      return html;
    })
    .join('');
}

/** Gemini replies are Markdown: convert them to proper headings, lists and bold text. */
function markdownToWordHtml(source: string): string {
  return parseMarkdown(source)
    .map((block) => {
      switch (block.type) {
        case 'heading': {
          const size = block.level === 1 ? 15 : block.level === 2 ? 13 : 11.5;
          return `<p style="margin:12pt 0 4pt 0;font-size:${size}pt;"><b>${runsToHtml(block.inline)}</b></p>`;
        }
        case 'list-item': {
          const left = 22 + block.depth * 18;
          return `<p style="margin:0 0 3pt ${left}pt;text-indent:-14pt;">${escapeHtml(block.marker)}&nbsp;&nbsp;${runsToHtml(block.inline)}</p>`;
        }
        case 'quote':
          return `<p style="margin:4pt 0 6pt 20pt;color:#555555;border-left:2pt solid #D4AF37;padding-left:8pt;"><i>${runsToHtml(block.inline)}</i></p>`;
        case 'rule':
          return '<hr/>';
        case 'code':
          return `<pre style="font-family:Consolas,'Courier New',monospace;font-size:9.5pt;background:#F4F4F4;padding:6pt;">${escapeHtml(block.text)}</pre>`;
        default:
          return `<p style="margin:0 0 7pt 0;">${runsToHtml(block.inline)}</p>`;
      }
    })
    .join('\n');
}

/**
 * Builds a Word-compatible document (HTML in a .doc wrapper) for a single entry.
 * Word, Google Docs and LibreOffice all open this format.
 */
function buildWordDocument(entry: JournalInteraction): string {
  const created = entry.createdAt
    ? new Date(entry.createdAt).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' })
    : 'Unknown';
  const tags = Array.isArray(entry.tags) ? entry.tags.filter(Boolean) : [];
  const messagesHtml = entry.messages
    .map((msg) => {
      const isModel = msg.role === 'model';
      const label = isModel
        ? '<p style="margin:16pt 0 3pt 0;color:#9E7A1C;font-size:9.5pt;letter-spacing:1pt;"><b>GEMINI</b></p>'
        : '<p style="margin:16pt 0 3pt 0;color:#333333;font-size:9.5pt;letter-spacing:1pt;"><b>YOU</b></p>';
      const body = isModel
        ? markdownToWordHtml(msg.content)
        : `<p style="margin:0 0 7pt 0;">${escapeHtml(msg.content).replace(/\n/g, '<br/>')}</p>`;
      return label + body;
    })
    .join('\n');

  return `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">
<head><meta charset="utf-8"><title>${escapeHtml(entry.title || 'Reflection')}</title></head>
<body style="font-family:Georgia,serif;font-size:11pt;line-height:1.5;">
<h1 style="font-size:18pt;margin-bottom:4pt;">${escapeHtml(entry.title || 'Untitled Reflection')}</h1>
<p style="color:#666666;margin:0 0 12pt 0;">${escapeHtml(created)} &nbsp;|&nbsp; Mode: ${escapeHtml(entry.mode || 'reflect')}${
    entry.mood ? ' &nbsp;|&nbsp; Mood: ' + escapeHtml(String(entry.mood)) : ''
  }${tags.length ? ' &nbsp;|&nbsp; Tags: ' + tags.map((t) => escapeHtml(t)).join(', ') : ''}</p>
<hr/>
${messagesHtml}
</body></html>`;
}

/**
 * Export ONE journal entry as a PDF (server-rendered, token-verified) or a Word document.
 */
export async function exportSingleEntry(entry: JournalInteraction, format: 'pdf' | 'doc'): Promise<void> {
  if (format === 'doc') {
    const html = buildWordDocument(entry);
    const blob = new Blob(['\ufeff', html], { type: 'application/msword' });
    triggerDownload(blob, buildEntryFilename(entry, 'doc'));
    return;
  }

  const token = await auth.getIdToken();
  const response = await fetch('/api/export/pdf', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ entries: [entry], tz: Intl.DateTimeFormat().resolvedOptions().timeZone }),
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.error || `Server responded with HTTP ${response.status}`);
  }

  const blob = await response.blob();
  triggerDownload(blob, buildEntryFilename(entry, 'pdf'));
}
