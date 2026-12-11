import { GoogleGenAI, ThinkingLevel, type Content, type Part } from '@google/genai';
import type { Response } from 'express';
import {
  buildSystemInstruction,
  extractGroundingSources,
  extractSvgBlock,
  formatUpstreamError,
  needsWebSearchHeuristic,
} from '../src/shared/logic';
import { getModelById } from '../src/shared/models';
import type {
  AttachmentItem,
  ImageAspectRatio,
  ImageQuality,
  ImageStyle,
  Language,
  ProviderId,
  SearchSource,
  ThinkingMode,
  ToolId,
  WebSearchMode,
} from '../src/shared/types';
import { getVaultKey } from './vault';
import { performLiveWebSearch } from './webSearch';

const FREE_SERVER_GEMINI_MODELS = new Set(['gemini-4-hydrogen', 'gemini-3.5-flash-lite']);

function createGeminiClient(apiKey: string): GoogleGenAI {
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function writeSse(res: Response, event: string, data: unknown) {
  res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
}

function resolveLegacyModelId(modelId: string): string {
  if (modelId === 'gemini-4-hydrogen') return 'nothing-4.5-pro';
  if (modelId === 'gemini-3.5-flash-lite') return 'nothing-flash';
  return modelId;
}

function mapThinkingLevel(tier?: string): ThinkingLevel {
  switch (tier) {
    case 'xhigh':
      return ThinkingLevel.XHIGH;
    case 'high':
      return ThinkingLevel.HIGH;
    case 'medium':
      return ThinkingLevel.MEDIUM;
    default:
      return ThinkingLevel.LOW;
  }
}

interface IncomingMessage {
  role: 'user' | 'assistant';
  content: string;
  attachments?: AttachmentItem[];
}

export async function handleChatStream(
  res: Response,
  sessionId: string,
  payload: {
    messages: IncomingMessage[];
    modelId: string;
    provider: ProviderId;
    toolId: ToolId;
    language: Language;
    webSearchMode: WebSearchMode;
    thinkingMode?: ThinkingMode;
  },
) {
  const {
    messages,
    modelId: rawModelId,
    provider,
    toolId,
    language,
    webSearchMode,
    thinkingMode = 'auto',
  } = payload;

  if (!Array.isArray(messages) || messages.length === 0) {
    res.status(400).json({ error: 'Messages array is required.' });
    return;
  }

  const resolvedId = resolveLegacyModelId(rawModelId);
  const modelDef = getModelById(resolvedId);
  const lastUserMsg = [...messages].reverse().find((m) => m.role === 'user');
  const lastQuery = lastUserMsg?.content || '';

  const shouldSearch =
    webSearchMode === 'on' ||
    (webSearchMode === 'auto' && needsWebSearchHeuristic(lastQuery));

  const systemInstruction = buildSystemInstruction(
    toolId || 'general',
    language || 'en',
    shouldSearch,
    resolvedId,
  );

  // Set up SSE headers
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  writeSse(res, 'meta', { webSearchUsed: shouldSearch, modelId: resolvedId, provider });

  // Perform real multi-source live web search upfront so all providers & fallback paths get real sources
  let liveSearchContext = '';
  let initialSources: SearchSource[] = [];
  if (shouldSearch && lastQuery.trim()) {
    const searchOut = await performLiveWebSearch(lastQuery, language || 'en');
    initialSources = searchOut.sources;
    liveSearchContext = searchOut.contextBlock;
    if (initialSources.length > 0) {
      writeSse(res, 'sources', { sources: initialSources });
    }
  }

  try {
    if (provider === 'gemini') {
      const baseUpstream = modelDef?.upstreamModelId || (FREE_SERVER_GEMINI_MODELS.has(rawModelId) ? rawModelId : 'gemini-4-hydrogen');
      const wantsThinking =
        thinkingMode === 'on' || (thinkingMode === 'auto' && Boolean(modelDef?.supportsThinking));
      // gemini-3.5-flash-lite defaults to MINIMAL; upgrade to gemini-4-hydrogen if user explicitly forced Thinking ON
      const upstreamModel =
        wantsThinking && baseUpstream === 'gemini-3.5-flash-lite'
          ? 'gemini-4-hydrogen'
          : baseUpstream;
      const thinkingLevel = wantsThinking ? mapThinkingLevel(modelDef?.thinkingTier) : undefined;

      await streamGemini({
        res,
        sessionId,
        displayModelId: resolvedId,
        upstreamModel,
        messages,
        systemInstruction: systemInstruction + liveSearchContext,
        shouldSearch,
        thinkingLevel,
        initialSources,
      });
    } else if (provider === 'openai' || provider === 'openrouter') {
      await streamOpenAiCompatible({
        res,
        sessionId,
        provider,
        modelId: modelDef?.upstreamModelId || resolvedId,
        messages,
        systemInstruction: systemInstruction + liveSearchContext,
      });
    } else if (provider === 'anthropic') {
      await streamAnthropic({
        res,
        sessionId,
        modelId: modelDef?.upstreamModelId || resolvedId,
        messages,
        systemInstruction: systemInstruction + liveSearchContext,
      });
    } else {
      writeSse(res, 'error', { message: `Unsupported provider: ${provider}` });
    }
  } catch (err) {
    const formattedErr = formatUpstreamError(err);
    if (shouldSearch && initialSources.length > 0 && isTransientError(err)) {
      const thoughtMsg =
        language === 'ar'
          ? `تم استرجاع ${initialSources.length} مصادر حية من الويب (${initialSources.filter((s) => s.verified).length} موثقة). تعذّر إكمال التوليد عبر النموذج مؤقتاً (${formattedErr})، لذا يتم عرض خلاصة المصادر المستخلصة مباشرة.`
          : language === 'fr'
            ? `${initialSources.length} sources Web récupérées en direct. Synthèse LLM temporairement indisponible (${formattedErr}) ; affichage direct des résultats vérifiés.`
            : `Retrieved ${initialSources.length} live web sources (${initialSources.filter((s) => s.verified).length} verified). Primary LLM synthesis hit a temporary limit (${formattedErr}), falling back to direct source synthesis.`;
      writeSse(res, 'thought', { text: thoughtMsg });

      const heading =
        language === 'ar'
          ? `### نتائج البحث المباشر في الويب لـ: "${lastQuery}"\n\n> ملاحظة: واجه محرك التوليد الأساسي ضغطاً مؤقتاً، وفيما يلي النتائج الحية المستخلصة مباشرة من المصادر:\n`
          : language === 'fr'
            ? `### Résultats Web en direct pour : "${lastQuery}"\n\n> Note : Le moteur principal a atteint une limite temporaire. Voici les résultats extraits en direct :\n`
            : `### Live Web Search Findings for: "${lastQuery}"\n\n> Note: Primary model synthesis hit a temporary rate limit; here are the verified live findings retrieved across ${initialSources.length} sources:\n`;

      const verifiedList = initialSources.filter((s) => s.verified);
      const unverifiedList = initialSources.filter((s) => !s.verified);
      const formatList = (items: SearchSource[], badge: string) =>
        items
          .map(
            (s, i) =>
              `${i + 1}. **[${s.title}](${s.url})** — \`${s.domain}\`${s.publishedDate ? ` (${s.publishedDate})` : ''} · *${badge}*${s.snippet ? `\n   ${s.snippet}` : ''}`,
          )
          .join('\n\n');

      const sections: string[] = [heading];
      if (verifiedList.length > 0) {
        sections.push(
          (language === 'ar'
            ? '#### معلومات من مصادر موثوقة\n'
            : language === 'fr'
              ? '#### Sources vérifiées\n'
              : '#### Verified / Authoritative Sources\n') +
            formatList(verifiedList, language === 'ar' ? 'موثق' : language === 'fr' ? 'Vérifiée' : 'Verified'),
        );
      }
      if (unverifiedList.length > 0) {
        sections.push(
          (language === 'ar'
            ? '#### نتائج ويب إضافية (غير مؤكدة بعد)\n'
            : language === 'fr'
              ? '#### Résultats Web complémentaires\n'
              : '#### Additional Web Snippets (Unverified)\n') +
            formatList(unverifiedList, language === 'ar' ? 'نتيجة ويب' : language === 'fr' ? 'Résultat Web' : 'Web Result'),
        );
      }

      writeSse(res, 'delta', { text: sections.join('\n\n') });
    } else {
      writeSse(res, 'error', { message: formattedErr });
    }
  } finally {
    writeSse(res, 'done', {});
    res.end();
  }
}

function isTransientError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return /\b(503|429|UNAVAILABLE|RESOURCE_EXHAUSTED|high demand|quota|exceeded|rate[- ]?limit)\b/i.test(msg);
}

async function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function streamGemini(opts: {
  res: Response;
  sessionId: string;
  displayModelId: string;
  upstreamModel: string;
  messages: IncomingMessage[];
  systemInstruction: string;
  shouldSearch: boolean;
  thinkingLevel?: ThinkingLevel;
  initialSources: SearchSource[];
}) {
  const {
    res,
    sessionId,
    displayModelId,
    upstreamModel,
    messages,
    systemInstruction,
    shouldSearch,
    thinkingLevel,
    initialSources,
  } = opts;
  const vaultKey = getVaultKey(sessionId, 'gemini');
  const serverKey = process.env.GEMINI_API_KEY;

  if (!FREE_SERVER_GEMINI_MODELS.has(upstreamModel) && !vaultKey) {
    throw new Error(
      `Model "${displayModelId}" is not available on the current server tier.`,
    );
  }

  const effectiveKey = vaultKey || serverKey;
  if (!effectiveKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }

  const ai = createGeminiClient(effectiveKey);
  const contents: Content[] = messages.slice(-24).map((msg) => {
    const parts: Part[] = [];
    if (Array.isArray(msg.attachments)) {
      for (const att of msg.attachments) {
        if (att.base64Data && (att.mimeType.startsWith('image/') || att.mimeType === 'application/pdf')) {
          parts.push({
            inlineData: {
              mimeType: att.mimeType,
              data: att.base64Data,
            },
          });
        } else if (att.extractedText) {
          parts.push({
            text: `\n[Attached File: ${att.name}]\n${att.extractedText}\n`,
          });
        }
      }
    }
    if (msg.content.trim()) {
      parts.push({ text: msg.content });
    } else if (parts.length > 0) {
      parts.push({ text: 'Analyze the attached content.' });
    }
    return {
      role: msg.role === 'assistant' ? 'model' : 'user',
      parts,
    };
  });

  const candidateModels =
    upstreamModel === 'gemini-4-hydrogen' && !vaultKey
      ? ['gemini-4-hydrogen', 'gemini-3.5-flash-lite']
      : [upstreamModel];

  let responseStream: AsyncIterable<any> | null = null;
  let lastErr: unknown = null;

  for (const candidate of candidateModels) {
    // Only gemini-4-hydrogen supports LOW/MEDIUM/HIGH/XHIGH thinkingConfig cleanly
    const candidateSupportsThinking = candidate === 'gemini-4-hydrogen' && Boolean(thinkingLevel);

    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        responseStream = await ai.models.generateContentStream({
          model: candidate,
          contents,
          config: {
            systemInstruction,
            ...(shouldSearch ? { tools: [{ googleSearch: {} }] } : {}),
            ...(candidateSupportsThinking
              ? {
                  thinkingConfig: {
                    thinkingLevel,
                    includeThoughts: true,
                  },
                }
              : {}),
          },
        });
        break;
      } catch (err) {
        lastErr = err;
        if (isTransientError(err) && attempt === 0) {
          await sleep(650);
          continue;
        }
        break;
      }
    }
    if (responseStream) break;
  }

  if (!responseStream) {
    throw lastErr || new Error('Model stream unavailable.');
  }

  const collectedSources: SearchSource[] = [...initialSources];
  const seenUrls = new Set<string>(initialSources.map((s) => s.url));
  let groundingAdded = false;

  for await (const chunk of responseStream) {
    const parts = chunk.candidates?.[0]?.content?.parts;
    if (Array.isArray(parts) && parts.length > 0) {
      for (const part of parts) {
        if (typeof part?.text === 'string' && part.text.length > 0) {
          if (part.thought === true) {
            writeSse(res, 'thought', { text: part.text });
          } else {
            writeSse(res, 'delta', { text: part.text });
          }
        }
      }
    } else if (chunk.text) {
      writeSse(res, 'delta', { text: chunk.text });
    }

    const grounding = chunk.candidates?.[0]?.groundingMetadata;
    if (grounding) {
      const parsed = extractGroundingSources(grounding);
      for (const s of parsed) {
        if (!seenUrls.has(s.url)) {
          seenUrls.add(s.url);
          collectedSources.push(s);
          groundingAdded = true;
        }
      }
    }
  }

  if (groundingAdded && collectedSources.length > 0) {
    writeSse(res, 'sources', { sources: collectedSources.slice(0, 10) });
  }
}

async function streamOpenAiCompatible(opts: {
  res: Response;
  sessionId: string;
  provider: 'openai' | 'openrouter';
  modelId: string;
  messages: IncomingMessage[];
  systemInstruction: string;
}) {
  const { res, sessionId, provider, modelId, messages, systemInstruction } = opts;
  const apiKey = getVaultKey(sessionId, provider);
  if (!apiKey) {
    throw new Error(`No API key connected for ${provider.toUpperCase()}. Please add and verify your key in Settings -> API Keys.`);
  }

  const endpoint =
    provider === 'openrouter'
      ? 'https://openrouter.ai/api/v1/chat/completions'
      : 'https://api.openai.com/v1/chat/completions';

  const formattedMessages = [
    { role: 'system', content: systemInstruction },
    ...messages.slice(-20).map((m) => {
      const contentParts: any[] = [];
      if (Array.isArray(m.attachments)) {
        for (const att of m.attachments) {
          if (att.base64Data && att.mimeType.startsWith('image/')) {
            contentParts.push({
              type: 'image_url',
              image_url: { url: `data:${att.mimeType};base64,${att.base64Data}` },
            });
          } else if (att.extractedText) {
            contentParts.push({
              type: 'text',
              text: `[File: ${att.name}]\n${att.extractedText}`,
            });
          }
        }
      }
      if (m.content.trim()) {
        contentParts.push({ type: 'text', text: m.content });
      }
      return {
        role: m.role,
        content: contentParts.length === 1 && contentParts[0].type === 'text' ? contentParts[0].text : contentParts,
      };
    }),
  ];

  const upstream = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: modelId,
      messages: formattedMessages,
      stream: true,
    }),
  });

  if (!upstream.ok || !upstream.body) {
    const errText = await upstream.text();
    throw new Error(`${provider.toUpperCase()} API error (${upstream.status}): ${errText.slice(0, 220)}`);
  }

  const reader = upstream.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let insideThinkTag = false;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed.startsWith('data:')) continue;
      const dataStr = trimmed.slice(5).trim();
      if (dataStr === '[DONE]') continue;
      try {
        const parsed = JSON.parse(dataStr);
        const choiceDelta = parsed?.choices?.[0]?.delta;
        const reasoning = choiceDelta?.reasoning_content || choiceDelta?.reasoning;
        if (typeof reasoning === 'string' && reasoning.length > 0) {
          writeSse(res, 'thought', { text: reasoning });
        }
        const delta = choiceDelta?.content;
        if (typeof delta === 'string' && delta.length > 0) {
          if (delta.includes('<think>')) {
            insideThinkTag = true;
            const cleaned = delta.replace('<think>', '');
            if (cleaned) writeSse(res, 'thought', { text: cleaned });
          } else if (delta.includes('</think>')) {
            const [thoughtEnd, answerStart] = delta.split('</think>');
            if (thoughtEnd) writeSse(res, 'thought', { text: thoughtEnd });
            insideThinkTag = false;
            if (answerStart) writeSse(res, 'delta', { text: answerStart });
          } else if (insideThinkTag) {
            writeSse(res, 'thought', { text: delta });
          } else {
            writeSse(res, 'delta', { text: delta });
          }
        }
      } catch {
        // Ignore partial JSON lines
      }
    }
  }
}

async function streamAnthropic(opts: {
  res: Response;
  sessionId: string;
  modelId: string;
  messages: IncomingMessage[];
  systemInstruction: string;
}) {
  const { res, sessionId, modelId, messages, systemInstruction } = opts;
  const apiKey = getVaultKey(sessionId, 'anthropic');
  if (!apiKey) {
    throw new Error('No API key connected for Anthropic Claude. Please add and verify your key in Settings -> API Keys.');
  }

  const formattedMessages = messages.slice(-20).map((m) => {
    const contentBlocks: any[] = [];
    if (Array.isArray(m.attachments)) {
      for (const att of m.attachments) {
        if (att.base64Data && att.mimeType.startsWith('image/')) {
          contentBlocks.push({
            type: 'image',
            source: {
              type: 'base64',
              media_type: att.mimeType,
              data: att.base64Data,
            },
          });
        } else if (att.extractedText) {
          contentBlocks.push({
            type: 'text',
            text: `[File: ${att.name}]\n${att.extractedText}`,
          });
        }
      }
    }
    if (m.content.trim()) {
      contentBlocks.push({ type: 'text', text: m.content });
    }
    return {
      role: m.role,
      content: contentBlocks,
    };
  });

  const upstream = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model: modelId,
      max_tokens: 4096,
      system: systemInstruction,
      messages: formattedMessages,
      stream: true,
    }),
  });

  if (!upstream.ok || !upstream.body) {
    const errText = await upstream.text();
    throw new Error(`Anthropic API error (${upstream.status}): ${errText.slice(0, 220)}`);
  }

  const reader = upstream.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed.startsWith('data:')) continue;
      const dataStr = trimmed.slice(5).trim();
      try {
        const parsed = JSON.parse(dataStr);
        if (parsed?.type === 'content_block_delta' && parsed?.delta?.type === 'thinking_delta' && typeof parsed?.delta?.thinking === 'string') {
          writeSse(res, 'thought', { text: parsed.delta.thinking });
        } else if (parsed?.type === 'content_block_delta' && typeof parsed?.delta?.text === 'string') {
          writeSse(res, 'delta', { text: parsed.delta.text });
        }
      } catch {
        // Ignore partial SSE lines
      }
    }
  }
}

export async function handleEnhanceImagePrompt(payload: {
  prompt: string;
  style: ImageStyle;
  aspectRatio: ImageAspectRatio;
  language: Language;
}): Promise<{ enhancedPrompt: string }> {
  const { prompt, style, aspectRatio, language } = payload;
  if (!prompt || !prompt.trim()) {
    throw new Error('Prompt is required.');
  }
  const serverKey = process.env.GEMINI_API_KEY;
  if (!serverKey) {
    throw new Error('Server AI key is unavailable.');
  }
  const ai = createGeminiClient(serverKey);
  const langName = language === 'ar' ? 'Arabic' : language === 'fr' ? 'French' : 'English';
  const result = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: `Expand and refine the following image prompt into a single vivid, cohesive visual description in ${langName} tailored for "${style}" style (${aspectRatio} aspect ratio). Add concrete lighting, camera/composition, materials, textures, and color palette details without extra commentary or markdown:\n\n${prompt.trim()}`,
  });
  const text = (result.text || '').trim();
  return { enhancedPrompt: text || prompt.trim() };
}

function ratioDimensions(ratio: ImageAspectRatio): { width: number; height: number } {
  switch (ratio) {
    case '16:9':
      return { width: 1280, height: 720 };
    case '9:16':
      return { width: 720, height: 1280 };
    case '4:3':
      return { width: 1024, height: 768 };
    case '3:4':
      return { width: 768, height: 1024 };
    default:
      return { width: 1024, height: 1024 };
  }
}

export async function handleImageGeneration(
  sessionId: string,
  payload: {
    prompt: string;
    style: ImageStyle;
    aspectRatio: ImageAspectRatio;
    quality: ImageQuality;
    count: number;
    modelId: string;
    referenceImageBase64?: string;
    referenceImageMimeType?: string;
  },
): Promise<{ images: string[]; modelId: string }> {
  const {
    prompt,
    style,
    aspectRatio,
    quality,
    count,
    modelId,
    referenceImageBase64,
    referenceImageMimeType,
  } = payload;

  if (!prompt || !prompt.trim()) {
    throw new Error('Prompt is required for image generation.');
  }

  const styledPrompt = `${prompt.trim()}. Artistic style: ${style}. High craftsmanship, cohesive lighting and composition.`;
  const safeCount = Math.min(Math.max(Number(count) || 1, 1), 4);

  // 1. Built-in NoThing Vector Art (SVG synthesis via free gemini-4-hydrogen)
  if (modelId === 'nothing-vector-studio') {
    const serverKey = process.env.GEMINI_API_KEY;
    if (!serverKey) {
      throw new Error('GEMINI_API_KEY is not configured on the server.');
    }
    const ai = createGeminiClient(serverKey);
    const { width, height } = ratioDimensions(aspectRatio);
    const parts: Part[] = [];
    if (referenceImageBase64) {
      const cleanBase64 = referenceImageBase64.includes(',')
        ? referenceImageBase64.split(',')[1]
        : referenceImageBase64;
      parts.push({
        inlineData: {
          mimeType: referenceImageMimeType || 'image/png',
          data: cleanBase64,
        },
      });
    }
    parts.push({
      text: `Create a richly detailed, multi-layered, museum-grade SVG artwork for: "${styledPrompt}".
Strict requirements:
- Output ONLY a single valid <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">...</svg> element (no markdown fences, no commentary).
- Include rich <defs> with linearGradient / radialGradient / filter blur or glow layers, background backdrop, foreground focal subject, atmospheric lighting shapes, and crisp geometric/organic paths.
- Ensure high contrast, balanced composition, and zero <script> tags or external URLs.`,
    });

    const genRes = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: [{ role: 'user', parts }],
    });

    const svg = extractSvgBlock(genRes.text || '');
    if (!svg) {
      throw new Error('Could not synthesize vector artwork. Try simplifying or refining the prompt.');
    }
    const dataUrl = `data:image/svg+xml;base64,${Buffer.from(svg, 'utf8').toString('base64')}`;
    return { images: [dataUrl], modelId };
  }

  // 2. Hugging Face FLUX.1 Schnell
  if (modelId === 'flux-1-schnell') {
    const hfKey = getVaultKey(sessionId, 'huggingface');
    if (!hfKey) {
      const err: any = new Error(
        'FLUX.1 Schnell requires connecting a Hugging Face token in Settings -> API Keys.',
      );
      err.code = 'IMAGE_KEY_REQUIRED';
      err.status = 400;
      throw err;
    }
    const { width, height } = ratioDimensions(aspectRatio);
    const hfRes = await fetch(
      'https://router.huggingface.co/hf-inference/models/black-forest-labs/FLUX.1-schnell',
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${hfKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          inputs: styledPrompt,
          parameters: {
            width,
            height,
            num_inference_steps: quality === 'hd' ? 8 : 4,
          },
        }),
        signal: AbortSignal.timeout(45000),
      },
    );
    if (!hfRes.ok) {
      const errTxt = await hfRes.text();
      throw new Error(`Hugging Face API error (${hfRes.status}): ${errTxt.slice(0, 180)}`);
    }
    const contentType = hfRes.headers.get('content-type') || 'image/png';
    const arrBuf = await hfRes.arrayBuffer();
    const b64 = Buffer.from(arrBuf).toString('base64');
    return { images: [`data:${contentType};base64,${b64}`], modelId };
  }

  // 3. OpenAI gpt-image-1 or dall-e-3
  const openAiKey = getVaultKey(sessionId, 'openai');
  if (!openAiKey) {
    const err: any = new Error(
      'This raster model requires connecting your OpenAI API key in Settings -> API Keys, or switch to NoThing Vector Art.',
    );
    err.code = 'IMAGE_KEY_REQUIRED';
    err.status = 400;
    throw err;
  }

  const sizeMap: Record<ImageAspectRatio, string> =
    modelId === 'dall-e-3'
      ? {
          '1:1': '1024x1024',
          '16:9': '1792x1024',
          '9:16': '1024x1792',
          '4:3': '1792x1024',
          '3:4': '1024x1792',
        }
      : {
          '1:1': '1024x1024',
          '16:9': '1536x1024',
          '9:16': '1024x1536',
          '4:3': '1536x1024',
          '3:4': '1024x1536',
        };

  if (referenceImageBase64 && modelId === 'gpt-image-1') {
    const cleanBase64 = referenceImageBase64.includes(',')
      ? referenceImageBase64.split(',')[1]
      : referenceImageBase64;
    const blob = new Blob([Buffer.from(cleanBase64, 'base64')], {
      type: referenceImageMimeType || 'image/png',
    });
    const form = new FormData();
    form.append('model', 'gpt-image-1');
    form.append('prompt', styledPrompt);
    form.append('image', blob, 'reference.png');
    form.append('n', String(safeCount));
    form.append('size', sizeMap[aspectRatio] || '1024x1024');

    const editRes = await fetch('https://api.openai.com/v1/images/edits', {
      method: 'POST',
      headers: { Authorization: `Bearer ${openAiKey}` },
      body: form,
    });
    const editJson: any = await editRes.json();
    if (!editRes.ok) {
      throw new Error(editJson?.error?.message || `OpenAI Image Edit error (${editRes.status})`);
    }
    const images = (editJson.data || [])
      .map((item: any) => (item.b64_json ? `data:image/png;base64,${item.b64_json}` : item.url))
      .filter(Boolean);
    return { images, modelId };
  }

  const body: any = {
    model: modelId === 'dall-e-3' ? 'dall-e-3' : 'gpt-image-1',
    prompt: styledPrompt,
    n: modelId === 'dall-e-3' ? 1 : safeCount,
    size: sizeMap[aspectRatio] || '1024x1024',
  };
  if (modelId === 'dall-e-3') {
    body.quality = quality === 'hd' ? 'hd' : 'standard';
    body.response_format = 'b64_json';
  } else {
    body.quality = quality === 'hd' ? 'high' : 'medium';
  }

  const genRes = await fetch('https://api.openai.com/v1/images/generations', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${openAiKey}`,
    },
    body: JSON.stringify(body),
  });
  const genJson: any = await genRes.json();
  if (!genRes.ok) {
    throw new Error(genJson?.error?.message || `OpenAI Image API error (${genRes.status})`);
  }

  const images = (genJson.data || [])
    .map((item: any) => (item.b64_json ? `data:image/png;base64,${item.b64_json}` : item.url))
    .filter(Boolean);
  return { images, modelId };
}
