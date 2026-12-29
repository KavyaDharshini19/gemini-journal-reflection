import { initializeApp, getApps } from 'firebase-admin/app';
import { renderMarkdownToPdf, toPdfSafe } from './src/utils/pdfMarkdown';
import { getAuth } from 'firebase-admin/auth';
import express, { Request, Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { GoogleGenAI } from '@google/genai';
import PDFDocument from 'pdfkit';

dotenv.config();

//const __filename = fileURLToPath(import.meta.url);
//const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3000

// Standard Top-Level Request Deserialization & Middleware
app.use(express.json({ limit: '5mb' }));
app.use(express.urlencoded({ extended: true, limit: '5mb' }));

// Lazy initialization helper for Google GenAI with GEMINI_API_KEY
let aiClient: GoogleGenAI | null = null;
function getGenAI(): GoogleGenAI {
  if (!aiClient) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new Error('GEMINI_API_KEY is not defined in the server environment.');
    }
    aiClient = new GoogleGenAI({ apiKey });
  }
  return aiClient;
}

// Resilient Model Fallback Ladder:
// Primary: "gemini-3.6-flash"
// High-Availability Fallback: "gemini-3.1-flash-lite"
// Dynamic Alias: "gemini-flash-latest"
// Deep Reasoning Fallback: "gemini-3.7-flash"
const MODEL_FALLBACK_LADDER = [
  'gemini-3.6-flash',
  'gemini-3.1-flash-lite',
  'gemini-flash-latest',
  'gemini-3.7-flash',
];

interface ChatMessagePayload {
  role: 'user' | 'model';
  content: string;
}

async function generateContentWithFallback(
  prompt: string,
  history: ChatMessagePayload[] = [],
  mode: 'reflect' | 'summarize' | 'brainstorm' = 'reflect'
): Promise<{ text: string; modelUsed: string }> {
  const ai = getGenAI();

  let systemInstruction = `You are a thoughtful, empathetic, and insightful journaling and reflection assistant.
Your goal is to help the user unpack their thoughts, cultivate clarity, gain emotional self-awareness, and uncover constructive insights.
Be grounded, conversational, and direct. Format your responses with clean Markdown, thoughtful bullet points or reflection questions when appropriate, but never overwhelm the user.`;

  if (mode === 'summarize') {
    systemInstruction = `You are an expert executive summarizer and reflective analyst.
Provide a concise, high-value summary of the user's journal entry or reflection conversation.
Structure your output into:
1. **Core Essence**: 2-3 sentences capturing the primary thought or challenge.
2. **Key Themes & Emotions**: Bullet points noting emotions, recurring patterns, or breakthroughs.
3. **Actionable Takeaways / Gentle Prompts**: 2-3 next steps or questions for future reflection.

Finally, at the very end of your response, infer a single lowercase mood word that best characterizes the user's emotional state in this entry (e.g., hopeful, stressed, curious, calm, energized, reflective, overwhelmed, grateful, anxious, determined, content, inspired, fatigued, joyful).
Format the last line strictly as:
MOOD: <single_word>`;
  } else if (mode === 'brainstorm') {
    systemInstruction = `You are a creative brainstorming partner for personal reflection, creative ideas, and problem solving.
Help the user explore possibilities, angles they may not have considered, and lateral solutions.
Use organized headings, actionable bullet points, and an encouraging, inquisitive tone.`;
  }

  // Construct contents including conversation turns
  const formattedContents = [
    ...history.map((msg) => ({
      role: msg.role === 'model' ? 'model' : 'user',
      parts: [{ text: msg.content }],
    })),
    {
      role: 'user',
      parts: [{ text: prompt }],
    },
  ];

  let lastError: any = null;

  for (const modelName of MODEL_FALLBACK_LADDER) {
    try {
      const response = await ai.models.generateContent({
        model: modelName,
        contents: formattedContents,
        config: {
          systemInstruction,
          temperature: 0.7,
          maxOutputTokens: MAX_OUTPUT_TOKENS,
        },
      });

      const responseText = response.text || '';
      if (responseText.trim().length > 0) {
        return { text: responseText, modelUsed: modelName };
      }
    } catch (err: any) {
      lastError = err;
      console.warn(`[Gemini Fallback] Model ${modelName} failed or throttled:`, err?.message || err);
      // Sequentially attempt the next model in the fallback ladder
    }
  }

  throw new Error(
    `Failed to generate reflection across all models in the fallback ladder. Last error: ${lastError?.message || 'Service unavailable'}`
  );
}

// ---------------------------------------------------------------------------
// Usage limits (protects the Gemini credit from a single heavy user or a bot)
// Counters live in this server's memory. With several Cloud Run instances each
// keeps its own count, so the real ceiling is DAILY_LIMIT x number of instances.
// ---------------------------------------------------------------------------
const DAILY_LIMIT = Number(process.env.DAILY_MESSAGE_LIMIT) || 50;
const BURST_LIMIT = 8; // max requests per user in any 60 seconds
const MAX_OUTPUT_TOKENS = 2500; // includes the model's thinking tokens
const usage = new Map<string, { day: string; count: number; recent: number[] }>();

function todayIST(): string {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
}

/** Returns an error message if the user is over a limit, otherwise counts the request. */
function checkAndCountUsage(uid: string): string | null {
  const now = Date.now();
  const day = todayIST();
  let u = usage.get(uid);
  if (!u || u.day !== day) {
    u = { day, count: 0, recent: [] };
    usage.set(uid, u);
  }
  u.recent = u.recent.filter((t) => now - t < 60_000);
  if (u.recent.length >= BURST_LIMIT) {
    return 'You are sending messages too quickly. Please wait a minute and try again.';
  }
  if (u.count >= DAILY_LIMIT) {
    return `Daily demo limit reached (${DAILY_LIMIT} Gemini messages per day). It resets at midnight IST. Thank you for trying the demo!`;
  }
  u.count += 1;
  u.recent.push(now);
  return null;
}

// Drop yesterday's counters once an hour so memory stays small
setInterval(() => {
  const day = todayIST();
  for (const [uid, u] of usage) if (u.day !== day) usage.delete(uid);
}, 3_600_000).unref();

// Health check endpoint
app.get('/api/health', (_req: Request, res: Response) => {
  res.json({
    status: 'ok',
    hasGeminiKey: Boolean(process.env.GEMINI_API_KEY),
    timestamp: new Date().toISOString(),
  });
});

// Gemini Reflect / Chat / Summarize Endpoint
app.post('/api/gemini/reflect', async (req: Request, res: Response) => {
  try {
    let auth: VerifiedAuth;
    try {
      auth = await verifyAuthToken(req.headers.authorization);
    } catch {
      res.status(401).json({ error: 'Authentication required. Please sign in again.' });
      return;
    }

    const data = req.body && typeof req.body === 'object' ? req.body : {};
    const prompt = typeof data.prompt === 'string' ? data.prompt.trim() : '';
    const history = Array.isArray(data.history) ? data.history : [];
    const mode = data.mode === 'summarize' || data.mode === 'brainstorm' ? data.mode : 'reflect';

    if (!prompt) {
      res.status(400).json({ error: 'A prompt or journal entry is required.' });
      return;
    }

    if (prompt.length > 20000) {
      res.status(400).json({ error: 'Entry exceeds maximum allowable character limit (20,000).' });
      return;
    }

    const limitMessage = checkAndCountUsage(auth.uid);
    if (limitMessage) {
      res.status(429).json({ error: limitMessage });
      return;
    }

    // Sanitize history
    const sanitizedHistory: ChatMessagePayload[] = history
      .filter((h: any) => h && typeof h === 'object' && typeof h.content === 'string')
      .slice(-10) // Keep recent 10 turns for context safety
      .map((h: any) => ({
        role: h.role === 'model' ? 'model' : 'user',
        content: String(h.content).slice(0, 10000),
      }));

    const result = await generateContentWithFallback(prompt, sanitizedHistory, mode);

    let cleanText = result.text;
    let inferredMood: string | undefined = undefined;

    if (mode === 'summarize') {
      const moodRegex = /(?:^|\n)\s*MOOD:\s*([a-zA-Z_-]{2,25})\s*$/im;
      const match = cleanText.match(moodRegex);
      if (match) {
        inferredMood = match[1].toLowerCase().trim().replace(/[^a-z_-]/g, '');
        cleanText = cleanText.replace(moodRegex, '').trim();
      } else {
        const secondaryMatch = cleanText.match(/MOOD:\s*([a-zA-Z_-]{2,25})/i);
        if (secondaryMatch) {
          inferredMood = secondaryMatch[1].toLowerCase().trim().replace(/[^a-z_-]/g, '');
          cleanText = cleanText.replace(/MOOD:\s*[a-zA-Z_-]{2,25}/gi, '').trim();
        } else {
          inferredMood = 'reflective';
        }
      }
    }

    res.json({
      success: true,
      text: cleanText,
      modelUsed: result.modelUsed,
      mood: inferredMood,
    });
  } catch (error: any) {
    console.error('Error generating reflection:', error);
    res.status(500).json({
      error: error?.message || 'An unexpected error occurred while generating your reflection.',
    });
  }
});

// --- Secure Export Endpoints (PDF & Plain Text) ---

interface VerifiedAuth {
  uid: string;
  email?: string;
}

const FIREBASE_PROJECT_ID = process.env.FIREBASE_PROJECT_ID || 'project-3411f6cd-5bd5-4def-95d';
const adminApp = getApps().length ? getApps()[0] : initializeApp({ projectId: FIREBASE_PROJECT_ID });

async function verifyAuthToken(authHeader: string | undefined): Promise<VerifiedAuth> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw new Error('Authentication required. Missing or malformed Authorization header.');
  }
  const token = authHeader.replace(/^Bearer\s+/, '').trim();
  if (!token) {
    throw new Error('Empty Bearer token.');
  }
  try {
    const decoded = await getAuth(adminApp).verifyIdToken(token);
    return { uid: decoded.uid, email: decoded.email };
  } catch {
    throw new Error('Invalid or expired authentication token.');
  }
}

function sanitizeText(str: unknown, maxLen = 15000): string {
  if (typeof str !== 'string') return '';
  return str
    .replace(/[\u0000-\u0008\u000B-\u000C\u000E-\u001F\u007F-\u009F]/g, '')
    .slice(0, maxLen);
}

// POST /api/export/pdf
// Generates a clean, server-side streamed PDF of user's journal entries
app.post('/api/export/pdf', async (req: Request, res: Response) => {
  try {
    const authHeader = req.headers.authorization;
    const verifiedAuth = await verifyAuthToken(authHeader);

    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const rawEntries = Array.isArray(body.entries) ? body.entries : [];

    // Show dates in the reader's own time zone (falls back to UTC)
    const tz = typeof body.tz === 'string' && body.tz.length < 60 ? body.tz : 'UTC';
    const formatWhen = (ms: number): string => {
      try {
        return `${new Date(ms).toLocaleString('en-US', { timeZone: tz, dateStyle: 'medium', timeStyle: 'short' })} (${tz})`;
      } catch {
        return new Date(ms).toUTCString();
      }
    };

    // Enforce resource limit: Cap at 200 entries per security directive
    const entries = rawEntries.slice(0, 200);

    // Cross-check ownership: ensure every entry belongs strictly to the authenticated user
    for (const entry of entries) {
      if (!entry || typeof entry !== 'object' || entry.userId !== verifiedAuth.uid) {
        res.status(403).json({
          error: 'Forbidden: Export contains entries not owned by the authenticated user.',
        });
        return;
      }
    }

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'attachment; filename="gemini-journal-archive.pdf"');

    const doc = new PDFDocument({
      size: 'A4',
      margins: { top: 45, bottom: 45, left: 50, right: 50 },
      bufferPages: true,
      info: {
        Title: 'Gemini Reflective Journal Archive',
        Author: verifiedAuth.email || verifiedAuth.uid,
      },
    });

    doc.pipe(res);

    // Title / Header
    doc.fillColor('#111111').fontSize(18).font('Helvetica-Bold').text(entries.length === 1 ? 'JOURNAL ENTRY' : 'JOURNAL ARCHIVE', { characterSpacing: 1.5 });
    doc.moveDown(0.2);
    doc.fontSize(8.5).font('Helvetica').fillColor('#666666').text(
      `Exported: ${formatWhen(Date.now())}   •   Owner: ${verifiedAuth.email || verifiedAuth.uid}   •   Entries: ${entries.length}`
    );
    doc.moveDown(0.4);

    // Accent line
    doc.strokeColor('#D4AF37').lineWidth(1.5).moveTo(50, doc.y).lineTo(545, doc.y).stroke();
    doc.moveDown(0.8);

    if (entries.length === 0) {
      doc.fillColor('#777777').fontSize(10).font('Helvetica-Oblique').text('No entries found in this journal archive.');
    } else {
      entries.forEach((entry: any, index: number) => {
        if (doc.y > 680) doc.addPage();

        const title = sanitizeText(entry.title || 'Untitled Reflection', 200);
        const mode = sanitizeText(entry.mode || 'reflect', 50).toUpperCase();
        const createdDate = entry.createdAt ? formatWhen(Number(entry.createdAt)) : 'Unknown';
        const messages = Array.isArray(entry.messages) ? entry.messages : [];
        const tags = Array.isArray(entry.tags) ? entry.tags.map((t: any) => sanitizeText(t, 30)).filter(Boolean) : [];
        const tagsText = tags.length > 0 ? `   |   TAGS: ${tags.join(', ')}` : '';
        const moodText = entry.mood ? `   |   MOOD: ${sanitizeText(entry.mood, 30).toUpperCase()}` : '';

        doc.fillColor('#1A1A1A').fontSize(12).font('Helvetica-Bold').text(toPdfSafe(entries.length === 1 ? title : `${index + 1}. ${title}`));
        doc.moveDown(0.15);
        doc.fontSize(8).font('Helvetica').fillColor('#888888').text(
          `MODE: ${mode}   |   DATE: ${createdDate}   |   MESSAGES: ${messages.length}${moodText}${tagsText}`
        );
        doc.moveDown(0.8);

        messages.forEach((msg: any) => {
          if (doc.y > 700) doc.addPage();

          const isModel = msg.role === 'model';
          const role = isModel ? 'Gemini' : 'You';
          const roleColor = isModel ? '#9E7A1C' : '#333333';
          const text = sanitizeText(msg.content, 8000);

          doc.fontSize(8.5).font('Helvetica-Bold').fillColor(roleColor).text(role.toUpperCase(), 56, doc.y, {
            characterSpacing: 0.8,
          });
          doc.moveDown(0.15);
          if (isModel) {
            // Gemini replies are Markdown: render headings, bold and lists properly
            renderMarkdownToPdf(doc, text, { x: 64 });
          } else {
            doc.fontSize(9.5).font('Helvetica').fillColor('#222222').text(toPdfSafe(text), 64, doc.y, {
              width: 481,
              lineGap: 2,
            });
            doc.x = 50;
          }
          doc.moveDown(0.35);
        });

        doc.x = 50;
        doc.moveDown(0.4);
        doc.strokeColor('#EEEEEE').lineWidth(0.5).moveTo(50, doc.y).lineTo(545, doc.y).stroke();
        doc.moveDown(0.8);
      });
    }

    // Add page numbers
    const range = doc.bufferedPageRange();
    for (let i = range.start; i < range.start + range.count; i++) {
      doc.switchToPage(i);
      doc.fontSize(8).font('Helvetica').fillColor('#999999').text(
        `Page ${i + 1} of ${range.count}   •   Confidential Personal Journal Archive`,
        50,
        785,
        { align: 'center', width: 495 }
      );
    }

    doc.end();
  } catch (error: any) {
    console.error('Export PDF error:', error);
    if (!res.headersSent) {
      res.status(500).json({ error: error?.message || 'Failed to generate PDF export.' });
    }
  }
});

// POST /api/export/txt
// Generates a clean, server-side streamed plain text archive
app.post('/api/export/txt', async (req: Request, res: Response) => {
  try {
    const authHeader = req.headers.authorization;
    const verifiedAuth = await verifyAuthToken(authHeader);

    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const rawEntries = Array.isArray(body.entries) ? body.entries : [];

    // Resource limit
    const entries = rawEntries.slice(0, 200);

    // Cross-check ownership
    for (const entry of entries) {
      if (!entry || typeof entry !== 'object' || entry.userId !== verifiedAuth.uid) {
        res.status(403).json({
          error: 'Forbidden: Export contains entries not owned by the authenticated user.',
        });
        return;
      }
    }

    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="gemini-journal-archive.txt"');

    let output = '';
    output += '================================================================================\n';
    output += '                      GEMINI REFLECTIVE JOURNAL ARCHIVE                         \n';
    output += '================================================================================\n';
    output += `Exported: ${new Date().toUTCString()}\n`;
    output += `Owner:    ${verifiedAuth.email || verifiedAuth.uid}\n`;
    output += `Entries:  ${entries.length}\n`;
    output += '================================================================================\n\n';

    if (entries.length === 0) {
      output += 'No reflections recorded in this journal.\n';
    } else {
      entries.forEach((entry: any, index: number) => {
        const title = sanitizeText(entry.title || 'Untitled Reflection', 200);
        const mode = sanitizeText(entry.mode || 'reflect', 50).toUpperCase();
        const createdDate = entry.createdAt ? new Date(entry.createdAt).toUTCString() : 'Unknown';
        const messages = Array.isArray(entry.messages) ? entry.messages : [];

        const tags = Array.isArray(entry.tags) ? entry.tags.map((t: any) => sanitizeText(t, 30)).filter(Boolean) : [];
        const tagsLine = tags.length > 0 ? `  |  Tags: ${tags.map((t: string) => '#' + t).join(', ')}` : '';
        const moodLine = entry.mood ? `  |  Mood: ${sanitizeText(entry.mood, 30)}` : '';

        output += `--------------------------------------------------------------------------------\n`;
        output += `ENTRY ${index + 1} OF ${entries.length}: ${title}\n`;
        output += `Mode: ${mode}  |  Date: ${createdDate}  |  Messages: ${messages.length}${moodLine}${tagsLine}\n`;
        output += `--------------------------------------------------------------------------------\n\n`;

        messages.forEach((msg: any) => {
          const role = msg.role === 'model' ? 'Gemini Assistant' : 'Journaler';
          const text = sanitizeText(msg.content, 15000);
          output += `[${role}]:\n${text}\n\n`;
        });

        output += '\n';
      });
    }

    output += '================================================================================\n';
    output += '                            END OF JOURNAL ARCHIVE                              \n';
    output += '================================================================================\n';

    res.send(output);
  } catch (error: any) {
    console.error('Export TXT error:', error);
    if (!res.headersSent) {
      res.status(500).json({ error: error?.message || 'Failed to generate text export.' });
    }
  }
});

// Vite Middleware for development vs Static serving for production
async function start() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath, {
      etag: false,
      lastModified: false,
      setHeaders: (res, filePath) => {
        if (filePath.includes('/assets/')) {
          res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        } else {
          res.setHeader('Cache-Control', 'no-store');
        }
      },
    }));
    app.get('/assets/*', (_req: Request, res: Response) => {
      res.status(404).end();
    });
    app.get('*', (_req: Request, res: Response) => {
      res.setHeader('Cache-Control', 'no-store');
      res.sendFile(path.join(distPath, 'index.html'), { etag: false, lastModified: false });
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

start().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
