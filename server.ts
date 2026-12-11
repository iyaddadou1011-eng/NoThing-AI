import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { handleChatStream, handleEnhanceImagePrompt, handleImageGeneration } from './server/aiRouter';
import { parseUploadedAttachment } from './server/files';
import {
  createSignedSessionToken,
  deleteVaultKey,
  getProviderStatuses,
  isValidProviderId,
  setVaultKey,
  testProviderKey,
  verifySessionToken,
} from './server/vault';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '25mb' }));

// Simple per-session rate limiter (token bucket per minute)
const rateBuckets = new Map<string, { count: number; resetAt: number }>();
function rateLimit(req: Request, res: Response, next: NextFunction) {
  const key = req.ip || 'local';
  const now = Date.now();
  const bucket = rateBuckets.get(key);
  if (!bucket || now > bucket.resetAt) {
    rateBuckets.set(key, { count: 1, resetAt: now + 60_000 });
    next();
    return;
  }
  if (bucket.count >= 60) {
    res.status(429).json({ error: 'Rate limit exceeded. Please wait a moment before sending more requests.' });
    return;
  }
  bucket.count += 1;
  next();
}

function requireVaultSession(req: Request, res: Response): string | null {
  const authHeader = req.headers.authorization;
  const rawToken = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : undefined;
  const sessionId = verifySessionToken(rawToken);
  if (!sessionId) {
    res.status(401).json({ error: 'Invalid or missing session token.' });
    return null;
  }
  return sessionId;
}

// Create ephemeral signed session token held in client memory
app.post('/api/session', (_req, res) => {
  const { token } = createSignedSessionToken();
  res.json({ token });
});

// Get provider connection status (never exposes raw API keys)
app.get('/api/providers/status', (req, res) => {
  const sessionId = requireVaultSession(req, res);
  if (!sessionId) return;
  res.json({ providers: getProviderStatuses(sessionId) });
});

// Test an API key live against its provider before saving
app.post('/api/providers/test', rateLimit, async (req, res) => {
  const sessionId = requireVaultSession(req, res);
  if (!sessionId) return;
  const { provider, apiKey } = req.body || {};
  if (!isValidProviderId(provider) || typeof apiKey !== 'string') {
    res.status(400).json({ error: 'Valid provider and apiKey are required.' });
    return;
  }
  const result = await testProviderKey(provider, apiKey);
  res.status(result.ok ? 200 : 400).json(result);
});

// Verify & store encrypted API key in server memory vault
app.post('/api/providers/key', rateLimit, async (req, res) => {
  const sessionId = requireVaultSession(req, res);
  if (!sessionId) return;
  const { provider, apiKey, skipTest } = req.body || {};
  if (!isValidProviderId(provider) || typeof apiKey !== 'string') {
    res.status(400).json({ error: 'Valid provider and apiKey are required.' });
    return;
  }
  if (!skipTest) {
    const testResult = await testProviderKey(provider, apiKey);
    if (!testResult.ok) {
      res.status(400).json({ error: testResult.message });
      return;
    }
  }
  const status = setVaultKey(sessionId, provider, apiKey);
  res.json({ status, providers: getProviderStatuses(sessionId) });
});

// Delete a provider API key from vault
app.delete('/api/providers/key/:provider', (req, res) => {
  const sessionId = requireVaultSession(req, res);
  if (!sessionId) return;
  const { provider } = req.params;
  if (!isValidProviderId(provider)) {
    res.status(400).json({ error: 'Invalid provider.' });
    return;
  }
  deleteVaultKey(sessionId, provider);
  res.json({ providers: getProviderStatuses(sessionId) });
});

// Parse uploaded PDF / DOCX / TXT / Image files
app.post('/api/files/parse', rateLimit, async (req, res) => {
  const sessionId = requireVaultSession(req, res);
  if (!sessionId) return;
  const { name, mimeType, base64Data } = req.body || {};
  if (typeof base64Data !== 'string' || typeof name !== 'string') {
    res.status(400).json({ error: 'File name and base64Data are required.' });
    return;
  }
  try {
    const parsed = await parseUploadedAttachment({
      name,
      mimeType: typeof mimeType === 'string' ? mimeType : '',
      base64Data,
    });
    res.json(parsed);
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : 'Failed to parse uploaded file.',
    });
  }
});

// Streaming multi-model chat with live Web Search & Thinking Mode
app.post('/api/chat/stream', rateLimit, async (req, res) => {
  const sessionId = requireVaultSession(req, res);
  if (!sessionId) return;
  const { messages, modelId, provider, toolId, language, webSearchMode, thinkingMode } = req.body || {};
  if (!isValidProviderId(provider) || typeof modelId !== 'string') {
    res.status(400).json({ error: 'Valid provider and modelId are required.' });
    return;
  }
  await handleChatStream(res, sessionId, {
    messages,
    modelId,
    provider,
    toolId: toolId || 'general',
    language: language || 'en',
    webSearchMode: webSearchMode || 'auto',
    thinkingMode: thinkingMode || 'auto',
  });
});

// Prompt enhancement endpoint for Image Studio
app.post('/api/images/enhance', rateLimit, async (req, res) => {
  const sessionId = requireVaultSession(req, res);
  if (!sessionId) return;
  try {
    const result = await handleEnhanceImagePrompt(req.body || {});
    res.json(result);
  } catch (err: any) {
    res.status(err?.status || 400).json({
      error: err instanceof Error ? err.message : 'Prompt enhancement failed.',
    });
  }
});

// Real image generation endpoint
app.post('/api/images/generate', rateLimit, async (req, res) => {
  const sessionId = requireVaultSession(req, res);
  if (!sessionId) return;
  try {
    const result = await handleImageGeneration(sessionId, req.body || {});
    res.json(result);
  } catch (err: any) {
    res.status(err?.status || 400).json({
      error: err instanceof Error ? err.message : 'Image generation failed.',
      code: err?.code,
    });
  }
});

async function startServer() {
  const port = Number(process.env.PORT) || 3000;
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
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`NOTHING AI server listening on http://0.0.0.0:${port}`);
  });
}

startServer();
