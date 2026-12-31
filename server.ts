import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { scrapeWebsite } from './server/scraper.ts';
import { generateDatasetInsights, type InsightsRequestPayload } from './server/gemini.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json({ limit: '2mb' }));

// Simple in-memory rate limiter for scraping endpoints (max 15 requests / minute per IP)
const scrapeBuckets = new Map<string, number[]>();
const SCRAPE_WINDOW_MS = 60_000;
const SCRAPE_MAX_REQ = 15;

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const timestamps = (scrapeBuckets.get(ip) || []).filter((ts) => now - ts < SCRAPE_WINDOW_MS);
  if (timestamps.length >= SCRAPE_MAX_REQ) {
    scrapeBuckets.set(ip, timestamps);
    return false;
  }
  timestamps.push(now);
  scrapeBuckets.set(ip, timestamps);
  return true;
}

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ ok: true, timestamp: new Date().toISOString() });
});

app.post('/api/scrape', async (req: Request, res: Response) => {
  const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
  if (!checkRateLimit(clientIp)) {
    res.status(429).json({
      error: 'Rate limit reached (15 scrapes per minute). Please wait briefly before scraping again.',
    });
    return;
  }

  const { url, maxPages, tableIndex, mode } = req.body ?? {};
  if (typeof url !== 'string' || !url.trim()) {
    res.status(400).json({ error: 'Please provide a valid website URL.' });
    return;
  }

  try {
    const allowedModes = new Set(['auto', 'table', 'headings', 'catalog']);
    const safeMode = typeof mode === 'string' && allowedModes.has(mode) ? (mode as 'auto' | 'table' | 'headings' | 'catalog') : 'auto';
    const safeMaxPages = typeof maxPages === 'number' && Number.isFinite(maxPages) ? maxPages : 1;
    const safeTableIndex =
      typeof tableIndex === 'number' && Number.isInteger(tableIndex) && tableIndex >= 0
        ? tableIndex
        : undefined;

    const result = await scrapeWebsite({
      url: url.trim(),
      maxPages: safeMaxPages,
      tableIndex: safeTableIndex,
      mode: safeMode,
    });
    res.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'An unexpected error occurred while scraping the website.';
    const status = message.toLowerCase().includes('robots.txt')
      ? 403
      : message.toLowerCase().includes('timed out')
        ? 504
        : 400;
    res.status(status).json({ error: message });
  }
});

app.post('/api/insights', async (req: Request, res: Response) => {
  const payload = req.body as Partial<InsightsRequestPayload> | undefined;
  if (!payload || typeof payload.sourceUrl !== 'string' || !Array.isArray(payload.numericStats)) {
    res.status(400).json({ error: 'Invalid analysis summary payload.' });
    return;
  }

  try {
    const insights = await generateDatasetInsights(payload as InsightsRequestPayload);
    res.json({ insights });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to generate AI insights.';
    const status = message.includes('GEMINI_API_KEY')
      ? 503
      : message.includes('429') || message.includes('RESOURCE_EXHAUSTED')
        ? 429
        : 500;
    res.status(status).json({ error: message });
  }
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Web Scraping & EDA Dashboard running at http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
