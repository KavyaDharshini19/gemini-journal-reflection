import { JournalInteraction } from '../types';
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
