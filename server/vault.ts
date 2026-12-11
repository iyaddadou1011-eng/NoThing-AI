import crypto from 'node:crypto';
import { GoogleGenAI } from '@google/genai';
import { maskApiKey } from '../src/shared/logic';
import type { ProviderConnectionStatus, ProviderId } from '../src/shared/types';

interface EncryptedEntry {
  iv: string;
  tag: string;
  ciphertext: string;
  maskedKey: string;
  lastTestedAt: number;
}

const VALID_PROVIDERS: ProviderId[] = ['gemini', 'openai', 'anthropic', 'openrouter', 'huggingface'];

// Keep encryption secret strictly server-side; ephemeral fallback if env var is unset
const SERVER_SECRET = process.env.VAULT_ENCRYPTION_SECRET && process.env.VAULT_ENCRYPTION_SECRET.length >= 16
  ? crypto.createHash('sha256').update(process.env.VAULT_ENCRYPTION_SECRET).digest()
  : crypto.randomBytes(32);

const SESSION_SIGNING_KEY = crypto.randomBytes(32);

// In-memory encrypted key vault: Map<sessionId, Map<ProviderId, EncryptedEntry>>
const vaultStore = new Map<string, Map<ProviderId, EncryptedEntry>>();

export function createSignedSessionToken(): { sessionId: string; token: string } {
  const sessionId = crypto.randomUUID();
  const sig = crypto.createHmac('sha256', SESSION_SIGNING_KEY).update(sessionId).digest('hex');
  return { sessionId, token: `${sessionId}.${sig}` };
}

export function verifySessionToken(token: string | undefined): string | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [sessionId, sig] = parts;
  if (!sessionId || !sig || sessionId.length > 100) return null;
  const expected = crypto.createHmac('sha256', SESSION_SIGNING_KEY).update(sessionId).digest('hex');
  const sigBuf = Buffer.from(sig, 'hex');
  const expBuf = Buffer.from(expected, 'hex');
  if (sigBuf.length !== expBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expBuf)) return null;
  return sessionId;
}

function encryptSecret(plaintext: string): Omit<EncryptedEntry, 'maskedKey' | 'lastTestedAt'> {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', SERVER_SECRET, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return {
    iv: iv.toString('hex'),
    tag: tag.toString('hex'),
    ciphertext: encrypted.toString('hex'),
  };
}

function decryptSecret(entry: EncryptedEntry): string {
  const decipher = crypto.createDecipheriv(
    'aes-256-gcm',
    SERVER_SECRET,
    Buffer.from(entry.iv, 'hex'),
  );
  decipher.setAuthTag(Buffer.from(entry.tag, 'hex'));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(entry.ciphertext, 'hex')),
    decipher.final(),
  ]);
  return decrypted.toString('utf8');
}

export function isValidProviderId(val: unknown): val is ProviderId {
  return typeof val === 'string' && VALID_PROVIDERS.includes(val as ProviderId);
}

export async function testProviderKey(
  provider: ProviderId,
  apiKey: string,
): Promise<{ ok: boolean; message: string }> {
  const trimmed = apiKey.trim();
  if (!trimmed || trimmed.length < 10 || trimmed.length > 512) {
    return { ok: false, message: 'API key format is invalid or too short.' };
  }

  try {
    if (provider === 'gemini') {
      const testAi = new GoogleGenAI({
        apiKey: trimmed,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      });
      await testAi.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: 'Respond with OK',
      });
      return { ok: true, message: 'Gemini API key verified successfully.' };
    }

    if (provider === 'openai') {
      const res = await fetch('https://api.openai.com/v1/models', {
        method: 'GET',
        headers: { Authorization: `Bearer ${trimmed}` },
        signal: AbortSignal.timeout(12000),
      });
      if (!res.ok) {
        const err = await res.text();
        return { ok: false, message: `OpenAI rejected key (${res.status}): ${err.slice(0, 140)}` };
      }
      return { ok: true, message: 'OpenAI API key verified successfully.' };
    }

    if (provider === 'anthropic') {
      const res = await fetch('https://api.anthropic.com/v1/models', {
        method: 'GET',
        headers: {
          'x-api-key': trimmed,
          'anthropic-version': '2023-06-01',
        },
        signal: AbortSignal.timeout(12000),
      });
      if (!res.ok) {
        const err = await res.text();
        return { ok: false, message: `Anthropic rejected key (${res.status}): ${err.slice(0, 140)}` };
      }
      return { ok: true, message: 'Anthropic API key verified successfully.' };
    }

    if (provider === 'openrouter') {
      const res = await fetch('https://openrouter.ai/api/v1/auth/key', {
        method: 'GET',
        headers: { Authorization: `Bearer ${trimmed}` },
        signal: AbortSignal.timeout(12000),
      });
      if (!res.ok) {
        const err = await res.text();
        return { ok: false, message: `OpenRouter rejected key (${res.status}): ${err.slice(0, 140)}` };
      }
      return { ok: true, message: 'OpenRouter API key verified successfully.' };
    }

    if (provider === 'huggingface') {
      const res = await fetch('https://huggingface.co/api/whoami-v2', {
        method: 'GET',
        headers: { Authorization: `Bearer ${trimmed}` },
        signal: AbortSignal.timeout(12000),
      });
      if (!res.ok) {
        const err = await res.text();
        return { ok: false, message: `Hugging Face rejected token (${res.status}): ${err.slice(0, 140)}` };
      }
      return { ok: true, message: 'Hugging Face token verified successfully.' };
    }

    return { ok: false, message: 'Unsupported provider.' };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : 'Network error while testing provider key.',
    };
  }
}

export function setVaultKey(sessionId: string, provider: ProviderId, apiKey: string): ProviderConnectionStatus {
  const clean = apiKey.trim();
  const encrypted = encryptSecret(clean);
  const maskedKey = maskApiKey(clean);
  const now = Date.now();
  let sessionMap = vaultStore.get(sessionId);
  if (!sessionMap) {
    sessionMap = new Map();
    vaultStore.set(sessionId, sessionMap);
  }
  sessionMap.set(provider, {
    ...encrypted,
    maskedKey,
    lastTestedAt: now,
  });
  return {
    provider,
    label: providerLabel(provider),
    connected: true,
    source: 'vault',
    maskedKey,
    lastTestedAt: now,
  };
}

export function deleteVaultKey(sessionId: string, provider: ProviderId): void {
  const sessionMap = vaultStore.get(sessionId);
  if (sessionMap) {
    sessionMap.delete(provider);
  }
}

export function getVaultKey(sessionId: string, provider: ProviderId): string | null {
  const entry = vaultStore.get(sessionId)?.get(provider);
  if (!entry) return null;
  try {
    return decryptSecret(entry);
  } catch {
    return null;
  }
}

export function getProviderStatuses(sessionId: string): ProviderConnectionStatus[] {
  const sessionMap = vaultStore.get(sessionId);
  const hasServerGemini = Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length > 5);

  return VALID_PROVIDERS.map((provider) => {
    const vaultEntry = sessionMap?.get(provider);
    if (vaultEntry) {
      return {
        provider,
        label: providerLabel(provider),
        connected: true,
        source: 'vault',
        maskedKey: vaultEntry.maskedKey,
        lastTestedAt: vaultEntry.lastTestedAt,
      };
    }
    if (provider === 'gemini' && hasServerGemini) {
      return {
        provider: 'gemini',
        label: providerLabel('gemini'),
        connected: true,
        source: 'server',
      };
    }
    return {
      provider,
      label: providerLabel(provider),
      connected: false,
      source: 'none',
    };
  });
}

function providerLabel(provider: ProviderId): string {
  switch (provider) {
    case 'gemini':
      return 'Google Gemini';
    case 'openai':
      return 'OpenAI GPT';
    case 'anthropic':
      return 'Anthropic Claude';
    case 'openrouter':
      return 'OpenRouter';
    case 'huggingface':
      return 'Hugging Face';
  }
}
