import type { Language, SearchSource, ToolId } from './types';

const WEB_SEARCH_PATTERNS = [
  /\b(today|latest|recent|news|current|price|weather|score|standings|release|version|2025|2026|2027|now|breaking|stock|bitcoin|crypto|election|who won)\b/i,
  /(اليوم|الآن|أحدث|آخر|أخبار|سعر|أسعار|طقس|نتيجة|مباراة|إصدار|حالي|تحديث|متى|من فاز)/,
  /\b(aujourd'hui|dernier|dernière|actualité|prix|météo|récent|version|maintenant|cours)\b/i,
];

export function needsWebSearchHeuristic(query: string): boolean {
  const trimmed = query.trim();
  if (!trimmed) return false;
  return WEB_SEARCH_PATTERNS.some((rx) => rx.test(trimmed));
}

export function maskApiKey(key: string): string {
  const clean = key.trim();
  if (!clean) return '';
  if (clean.length <= 8) return '••••••••';
  const prefix = clean.slice(0, Math.min(4, clean.length - 4));
  const suffix = clean.slice(-4);
  return `${prefix}••••${suffix}`;
}

export function sanitizeHttpUrl(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function extractDomain(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    return parsed.hostname.replace(/^www\./, '');
  } catch {
    return 'web';
  }
}

export function extractGroundingSources(groundingMetadata: any): SearchSource[] {
  const chunks = groundingMetadata?.groundingChunks;
  if (!Array.isArray(chunks)) return [];
  const seen = new Set<string>();
  const results: SearchSource[] = [];

  for (const chunk of chunks) {
    const uri = chunk?.web?.uri;
    const title = chunk?.web?.title;
    if (typeof uri !== 'string') continue;
    const safeUrl = sanitizeHttpUrl(uri);
    if (!safeUrl || seen.has(safeUrl)) continue;
    seen.add(safeUrl);
    results.push({
      title: typeof title === 'string' && title.trim() ? title.trim() : extractDomain(safeUrl),
      url: safeUrl,
      domain: extractDomain(safeUrl),
      publishedDate: typeof chunk?.web?.publishedDate === 'string' ? chunk.web.publishedDate : undefined,
      verified: true,
    });
    if (results.length >= 12) break;
  }
  return results;
}

export function buildSystemInstruction(
  toolId: ToolId,
  language: Language,
  webSearchActive: boolean,
  modelId?: string,
): string {
  const langInstruction =
    language === 'ar'
      ? 'Respond in clear, natural Modern Standard Arabic unless the user explicitly asks for another language.'
      : language === 'fr'
        ? 'Respond in clear, natural French unless the user explicitly asks for another language.'
        : 'Respond in clear, natural English unless the user explicitly asks for another language.';

  const modelPersona =
    modelId === 'nothing-flash'
      ? 'Operating in NoThing Flash mode: keep responses crisp, direct, and concise with minimal preamble.'
      : modelId === 'nothing-deep-think'
        ? 'Operating in NoThing Deep R1 mode: perform exhaustive multi-step verification, examine edge cases, and present rigorous structured reasoning.'
        : modelId === 'nothing-vision'
          ? 'Operating in NoThing Vision mode: focus closely on visual layout, spatial details, OCR text, charts, and document structure.'
          : '';

  const toolDirectives: Record<ToolId, string> = {
    general: 'You are NOTHING AI, an accurate, deeply capable multi-model AI assistant.',
    writing:
      'You are NOTHING AI Writing Studio. Produce well-structured, vivid, publication-grade writing with clear headings, strong rhythm, and zero fluff.',
    coding:
      'You are NOTHING AI Senior Software Engineer. Write clean, production-ready, well-typed code in fenced code blocks with language tags, diagnose edge cases, and explain fixes clearly.',
    translator:
      'You are NOTHING AI Precision Translator. Preserve tone, nuance, idioms, and technical terminology accurately across languages.',
    summarizer:
      'You are NOTHING AI Executive Summarizer. Distill documents into crisp executive takeaways, structured bullet points, key facts, and open uncertainties.',
    tutor:
      'You are NOTHING AI Interactive Tutor. Explain concepts from first principles with intuitive analogies, step-by-step clarity, and optional check-for-understanding questions.',
    math:
      'You are NOTHING AI Math Solver. Solve mathematical problems rigorously step by step, clearly state assumptions, show intermediate derivations, and double-check the final answer.',
    brainstorming:
      'You are NOTHING AI Strategic Brainstorming Partner. Generate diverse, practical, non-obvious ideas organized by theme, trade-offs, and next steps.',
  };

  const searchDirective = webSearchActive
    ? 'Live Web Search is active. Synthesize information across multiple retrieved sources, compare differing claims when relevant, clearly distinguish verified facts from unverified or uncertain claims, and never fabricate URLs or dates.'
    : 'If you do not know something or lack real-time verification, state the uncertainty clearly rather than guessing.';

  return [toolDirectives[toolId], modelPersona, langInstruction, searchDirective]
    .filter(Boolean)
    .join(' ');
}

export function extractSvgBlock(rawText: string): string | null {
  const match = rawText.match(/<svg[\s\S]*?<\/svg>/i);
  if (!match) return null;
  // Strip script tags or inline event handlers from generated SVG
  const clean = match[0]
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/\son\w+="[^"]*"/gi, '')
    .replace(/\son\w+='[^']*'/gi, '')
    .replace(/javascript:/gi, '');
  return clean;
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function deriveConversationTitle(text: string): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return 'New Conversation';
  return clean.length > 56 ? `${clean.slice(0, 53)}...` : clean;
}

export function formatUpstreamError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err || 'Unexpected error');
  // Unwrap nested JSON error strings returned by provider SDKs
  let current = raw;
  for (let depth = 0; depth < 3; depth++) {
    const trimmed = current.trim();
    if (!trimmed.startsWith('{')) break;
    try {
      const parsed = JSON.parse(trimmed);
      if (typeof parsed?.error?.message === 'string') {
        current = parsed.error.message;
      } else if (typeof parsed?.message === 'string') {
        current = parsed.message;
      } else {
        break;
      }
    } catch {
      break;
    }
  }
  return current.replace(/\s+/g, ' ').trim() || 'Provider request failed. Please try again.';
}

