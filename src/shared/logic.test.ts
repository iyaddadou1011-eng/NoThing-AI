import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSystemInstruction,
  deriveConversationTitle,
  extractDomain,
  extractGroundingSources,
  extractSvgBlock,
  formatFileSize,
  formatUpstreamError,
  maskApiKey,
  needsWebSearchHeuristic,
  sanitizeHttpUrl,
} from './logic';
import { CHAT_MODELS, getModelById } from './models';

test('needsWebSearchHeuristic detects time-sensitive queries across languages', () => {
  assert.equal(needsWebSearchHeuristic('What is the latest Bitcoin price today?'), true);
  assert.equal(needsWebSearchHeuristic('ما هو سعر الدولار اليوم في آخر الأخبار؟'), true);
  assert.equal(needsWebSearchHeuristic("Quelle est la météo aujourd'hui à Paris ?"), true);
  assert.equal(needsWebSearchHeuristic('Explain binary search trees in TypeScript'), false);
});

test('maskApiKey never exposes the middle secret segment', () => {
  assert.equal(maskApiKey('sk-proj-1234567890abcdef'), 'sk-p••••cdef');
  assert.equal(maskApiKey('short'), '••••••••');
  assert.equal(maskApiKey(''), '');
});

test('sanitizeHttpUrl blocks dangerous URI schemes', () => {
  assert.equal(sanitizeHttpUrl('https://example.com/news'), 'https://example.com/news');
  assert.equal(sanitizeHttpUrl('javascript:alert(1)'), null);
  assert.equal(sanitizeHttpUrl('data:text/html,<script>'), null);
  assert.equal(extractDomain('https://www.reuters.com/world'), 'reuters.com');
});

test('extractGroundingSources deduplicates and filters invalid URLs', () => {
  const sources = extractGroundingSources({
    groundingChunks: [
      { web: { uri: 'https://www.bbc.com/news/tech', title: 'BBC Tech' } },
      { web: { uri: 'https://www.bbc.com/news/tech', title: 'Duplicate' } },
      { web: { uri: 'javascript:void(0)', title: 'Bad Link' } },
      { web: { uri: 'https://openai.com/research', title: 'OpenAI Research' } },
    ],
  });
  assert.equal(sources.length, 2);
  assert.equal(sources[0].domain, 'bbc.com');
  assert.equal(sources[0].verified, true);
  assert.equal(sources[1].title, 'OpenAI Research');
});

test('buildSystemInstruction applies tool mode, model persona, language, and search truthfulness', () => {
  const prompt = buildSystemInstruction('coding', 'ar', true, 'nothing-deep-think');
  assert.match(prompt, /Modern Standard Arabic/);
  assert.match(prompt, /Senior Software Engineer/);
  assert.match(prompt, /NoThing Deep R1 mode/);
  assert.match(prompt, /distinguish verified facts/);

  const flashPrompt = buildSystemInstruction('general', 'en', false, 'nothing-flash');
  assert.match(flashPrompt, /NoThing Flash mode/);
});

test('NoThing chat models have distinct upstream tiers and capabilities', () => {
  const pro = getModelById('nothing-4.5-pro');
  const flash = getModelById('nothing-flash');
  const deep = getModelById('nothing-deep-think');
  assert.ok(pro && flash && deep);
  assert.notEqual(pro.thinkingTier, flash.thinkingTier);
  assert.notEqual(deep.thinkingTier, pro.thinkingTier);
  assert.equal(flash.upstreamModelId, 'gemini-3.5-flash-lite');
  assert.ok(CHAT_MODELS.length >= 4);
});

test('extractSvgBlock strips scripts and event handlers from SVG artwork', () => {
  const raw = 'Here is art:\n```svg\n<svg viewBox="0 0 100 100" onload="alert(1)"><script>evil()</script><circle cx="50" cy="50" r="40" onclick="hack()" /></svg>\n```';
  const clean = extractSvgBlock(raw);
  assert.ok(clean);
  assert.equal(clean.includes('<script'), false);
  assert.equal(clean.includes('onload='), false);
  assert.equal(clean.includes('onclick='), false);
  assert.match(clean, /<circle cx="50"/);
});

test('formatFileSize and deriveConversationTitle behave cleanly', () => {
  assert.equal(formatFileSize(1536), '1.5 KB');
  assert.equal(deriveConversationTitle('   '), 'New Conversation');
  assert.equal(deriveConversationTitle('Hello world'), 'Hello world');
});

test('formatUpstreamError unwraps nested JSON error messages', () => {
  const nested = JSON.stringify({
    error: {
      message: JSON.stringify({
        error: { code: 503, message: 'This model is currently experiencing high demand.' },
      }),
    },
  });
  assert.equal(
    formatUpstreamError(new Error(nested)),
    'This model is currently experiencing high demand.',
  );
  assert.equal(formatUpstreamError(new Error('Simple failure')), 'Simple failure');
});
