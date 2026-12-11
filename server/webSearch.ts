import { extractDomain, sanitizeHttpUrl } from '../src/shared/logic';
import type { Language, SearchSource } from '../src/shared/types';

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/<[^>]+>/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function unwrapDuckDuckGoUrl(rawHref: string): string | null {
  try {
    const normalized = rawHref.startsWith('//') ? `https:${rawHref}` : rawHref;
    const parsed = new URL(normalized, 'https://html.duckduckgo.com');
    const uddg = parsed.searchParams.get('uddg');
    if (uddg) {
      return sanitizeHttpUrl(decodeURIComponent(uddg));
    }
    return sanitizeHttpUrl(parsed.toString());
  } catch {
    return null;
  }
}

async function searchDuckDuckGo(query: string): Promise<SearchSource[]> {
  try {
    const url = `https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`;
    const res = await fetch(url, {
      method: 'GET',
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
        Accept: 'text/html,application/xhtml+xml',
      },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return [];
    const html = await res.text();

    const results: SearchSource[] = [];
    const seen = new Set<string>();

    // Match result blocks containing title anchor and optional snippet
    const linkRegex = /<a[^>]*class="[^"]*result__a[^"]*"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;
    const snippetRegex = /<a[^>]*class="[^"]*result__snippet[^"]*"[^>]*>([\s\S]*?)<\/a>|<div[^>]*class="[^"]*result__snippet[^"]*"[^>]*>([\s\S]*?)<\/div>/gi;

    const links: { url: string; title: string }[] = [];
    let match: RegExpExecArray | null;
    while ((match = linkRegex.exec(html)) !== null) {
      const cleanUrl = unwrapDuckDuckGoUrl(match[1]);
      const title = decodeHtmlEntities(match[2]);
      if (cleanUrl && title && !seen.has(cleanUrl) && !cleanUrl.includes('duckduckgo.com')) {
        seen.add(cleanUrl);
        links.push({ url: cleanUrl, title });
      }
      if (links.length >= 6) break;
    }

    const snippets: string[] = [];
    while ((match = snippetRegex.exec(html)) !== null) {
      snippets.push(decodeHtmlEntities(match[1] || match[2] || ''));
      if (snippets.length >= 6) break;
    }

    for (let i = 0; i < links.length; i++) {
      results.push({
        title: links[i].title,
        url: links[i].url,
        domain: extractDomain(links[i].url),
        snippet: snippets[i] || undefined,
        verified: false,
      });
    }

    return results;
  } catch {
    return [];
  }
}

async function searchWikipedia(query: string, language: Language): Promise<SearchSource[]> {
  const wikiLang = language === 'ar' ? 'ar' : language === 'fr' ? 'fr' : 'en';
  try {
    const endpoint = `https://${wikiLang}.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(
      query,
    )}&format=json&utf8=1&srlimit=3`;
    const res = await fetch(endpoint, {
      method: 'GET',
      headers: { 'User-Agent': 'NothingAI-Search/1.0' },
      signal: AbortSignal.timeout(7000),
    });
    if (!res.ok) return [];
    const json: any = await res.json();
    const items = json?.query?.search;
    if (!Array.isArray(items)) return [];

    return items
      .map((item: any): SearchSource | null => {
        const title = typeof item?.title === 'string' ? item.title.trim() : '';
        if (!title) return null;
        const pageUrl = `https://${wikiLang}.wikipedia.org/wiki/${encodeURIComponent(title.replace(/ /g, '_'))}`;
        const safeUrl = sanitizeHttpUrl(pageUrl);
        if (!safeUrl) return null;
        const publishedDate =
          typeof item?.timestamp === 'string' ? item.timestamp.slice(0, 10) : undefined;
        return {
          title: `${title} — Wikipedia`,
          url: safeUrl,
          domain: `${wikiLang}.wikipedia.org`,
          publishedDate,
          snippet: typeof item?.snippet === 'string' ? decodeHtmlEntities(item.snippet) : undefined,
          verified: true,
        };
      })
      .filter((x): x is SearchSource => x !== null);
  } catch {
    return [];
  }
}

export async function performLiveWebSearch(
  query: string,
  language: Language,
): Promise<{ sources: SearchSource[]; contextBlock: string }> {
  const cleanQuery = query.replace(/\s+/g, ' ').trim().slice(0, 220);
  if (!cleanQuery) {
    return { sources: [], contextBlock: '' };
  }

  const [ddgSources, wikiSources] = await Promise.all([
    searchDuckDuckGo(cleanQuery),
    searchWikipedia(cleanQuery, language),
  ]);

  const merged: SearchSource[] = [];
  const seen = new Set<string>();

  for (const s of [...wikiSources, ...ddgSources]) {
    if (!seen.has(s.url)) {
      seen.add(s.url);
      merged.push(s);
    }
    if (merged.length >= 8) break;
  }

  // Mark high-reputation authoritative domains as verified; others remain unverified web snippets
  const trustedSuffixes = ['.gov', '.edu', '.org', 'wikipedia.org', 'reuters.com', 'bbc.com', 'apnews.com', 'nature.com', 'ieee.org', 'github.com', 'mozilla.org'];
  const finalSources = merged.map((src) => ({
    ...src,
    verified:
      src.verified ||
      trustedSuffixes.some((suffix) => src.domain === suffix.replace(/^\./, '') || src.domain.endsWith(suffix)),
  }));

  if (finalSources.length === 0) {
    return { sources: [], contextBlock: '' };
  }

  const lines = finalSources.map((src, idx) => {
    const status = src.verified ? 'VERIFIED' : 'WEB_SNIPPET';
    const datePart = src.publishedDate ? ` | Date: ${src.publishedDate}` : '';
    const snippetPart = src.snippet ? ` — ${src.snippet}` : '';
    return `[${idx + 1}] [${status}] ${src.title} (${src.domain}${datePart}) ${src.url}${snippetPart}`;
  });

  const contextBlock = `\n\n[Live Multi-Source Web Search Results for: "${cleanQuery}"]\n${lines.join('\n')}\nCompare multiple sources above, cite dates/domains accurately, and clearly distinguish confirmed/verified facts from unverified claims.\n`;

  return {
    sources: finalSources,
    contextBlock,
  };
}
