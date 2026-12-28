import crypto from 'crypto';
import express, { type Request, type Response, type Router } from 'express';
import { GoogleGenAI } from '@google/genai';

type NarratorStyle = 'storyteller' | 'calm';
type AudiobookLang = 'hi' | 'en';

interface TranslationCacheEntry {
  paragraphs: string[][];
  sentences: string[];
  model: string;
  provider: 'gemini' | 'google-free' | 'mymemory-free';
  cachedAtMs: number;
}

interface StudioAudioCacheEntry {
  audioBase64: string;
  mimeType: string;
  byteLength: number;
  voice: string;
  style: NarratorStyle;
  model: string;
  scriptParagraphs: string[][];
  cachedAtMs: number;
}

const MAX_CACHE_ENTRIES = 250;
const MAX_STUDIO_CACHE_ENTRIES = 40;
const MAX_STUDIO_CACHE_BYTES = 48 * 1024 * 1024; // 48 MB RAM cap
const CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
const MAX_TOTAL_CHARS = 12000;
const MAX_PARAGRAPHS = 80;
const FREE_CHUNK_MAX_CHARS = 1100; // strictly < 1200 characters per request
const TTS_SINGLE_SHOT_MAX_CHARS = 3400; // safely synthesize single WAV; split to L16 PCM above this
const TTS_MODEL_NAME = 'gemini-3.8-flash-lite-tts';
const RATE_LIMIT_WINDOW_MS = 60 * 1000;
const RATE_LIMIT_MAX_PER_IP = 30;
const STUDIO_RATE_LIMIT_MAX_PER_IP = 18;

const STUDIO_VOICE_PRESETS: Record<
  NarratorStyle,
  { voice: string; hiStylePrompt: string; enStylePrompt: string }
> = {
  storyteller: {
    voice: 'Kore',
    hiStylePrompt:
      'Warm, expressive, engaging professional Indian Hindi audiobook narrator and storyteller. Speak in fluid, emotional, conversational Hindi with natural human intonation, gentle breathing pauses at commas and sentence endings, vivid warmth, and clear articulation. Never sound robotic, rushed, or monotone.',
    enStylePrompt:
      'Warm, expressive, engaging professional audiobook storyteller. Speak with natural human cadence, authentic emotional warmth, gentle breathing pauses, and crisp clarity. Never sound robotic or monotone.',
  },
  calm: {
    voice: 'Zephyr',
    hiStylePrompt:
      'Calm, soothing, serene Hindi audiobook guide. Speak softly and clearly in unhurried conversational Hindi with comforting warmth, soft gentle cadence, and restful pauses between ideas.',
    enStylePrompt:
      'Calm, soothing, serene audiobook guide. Speak softly and clearly with unhurried pacing, gentle reassuring warmth, and restful pauses between sentences.',
  },
};

const translationCache = new Map<string, TranslationCacheEntry>();
const studioAudioCache = new Map<string, StudioAudioCacheEntry>();
let studioCacheTotalBytes = 0;
const ipBuckets = new Map<string, number[]>();
const studioIpBuckets = new Map<string, number[]>();

let geminiClient: GoogleGenAI | null = null;
let audioAiClient: GoogleGenAI | null = null;
let cachedApiKey = '';
let cachedAudioApiKey = '';

function getConfiguredGeminiKey(): string {
  return (process.env.GEMINI_API_KEY || process.env.VITE_GEMINI_API_KEY || '').trim();
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = getConfiguredGeminiKey();
  if (!apiKey) return null;
  if (!geminiClient || cachedApiKey !== apiKey) {
    geminiClient = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
    cachedApiKey = apiKey;
  }
  return geminiClient;
}

// Audio TTS requires dedicated v1beta client per SDK 3.0+ guidance
function getAudioAiClient(): GoogleGenAI | null {
  const apiKey = getConfiguredGeminiKey();
  if (!apiKey) return null;
  if (!audioAiClient || cachedAudioApiKey !== apiKey) {
    audioAiClient = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
    cachedAudioApiKey = apiKey;
  }
  return audioAiClient;
}

function getClientIp(req: Request): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) {
    return fwd.split(',')[0].trim();
  }
  return req.ip || req.socket?.remoteAddress || 'unknown';
}

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const prev = ipBuckets.get(ip) || [];
  const fresh = prev.filter((ts) => now - ts < RATE_LIMIT_WINDOW_MS);
  if (fresh.length >= RATE_LIMIT_MAX_PER_IP) {
    ipBuckets.set(ip, fresh);
    return false;
  }
  fresh.push(now);
  ipBuckets.set(ip, fresh);
  if (ipBuckets.size > 500) {
    const oldestKey = ipBuckets.keys().next().value;
    if (oldestKey) ipBuckets.delete(oldestKey);
  }
  return true;
}

function readCache(key: string): TranslationCacheEntry | null {
  const entry = translationCache.get(key);
  if (!entry) return null;
  if (Date.now() - entry.cachedAtMs > CACHE_TTL_MS) {
    translationCache.delete(key);
    return null;
  }
  translationCache.delete(key);
  translationCache.set(key, entry);
  return entry;
}

function writeCache(key: string, entry: TranslationCacheEntry): void {
  translationCache.set(key, entry);
  while (translationCache.size > MAX_CACHE_ENTRIES) {
    const oldestKey = translationCache.keys().next().value;
    if (!oldestKey) break;
    translationCache.delete(oldestKey);
  }
}

function extractRetryableStatus(err: unknown): number {
  if (!err || typeof err !== 'object') return 500;
  const e = err as { status?: number; statusCode?: number; code?: number };
  if (typeof e.status === 'number' && e.status >= 400 && e.status < 600) return e.status;
  if (typeof e.statusCode === 'number' && e.statusCode >= 400 && e.statusCode < 600) return e.statusCode;
  if (typeof e.code === 'number' && e.code >= 400 && e.code < 600) return e.code;
  const msg = err instanceof Error ? err.message : String(err);
  if (/429|RESOURCE_EXHAUSTED|quota/i.test(msg)) return 429;
  if (/403|PERMISSION_DENIED|API_KEY_INVALID|invalid api key/i.test(msg)) return 403;
  if (/404|NOT_FOUND/i.test(msg)) return 404;
  return 502;
}

function splitHindiSentences(text: string): string[] {
  const cleaned = text.replace(/\s+/g, ' ').trim();
  if (!cleaned) return [];
  const raw = cleaned
    .split(/(?<=[।?!.])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (raw.length === 0) return [cleaned];

  const out: string[] = [];
  for (const part of raw) {
    if (part.length <= 210) {
      out.push(part);
      continue;
    }
    const clauses = part
      .split(/(?<=[,;:\u2014-])\s+/)
      .map((c) => c.trim())
      .filter(Boolean);
    let buf = '';
    for (const c of clauses) {
      if (!buf) buf = c;
      else if (buf.length + c.length + 1 <= 210) buf = `${buf} ${c}`;
      else {
        out.push(buf);
        buf = c;
      }
    }
    if (buf) out.push(buf);
  }
  return out;
}

function splitIntoChunksUnderLimit(text: string, maxChars = FREE_CHUNK_MAX_CHARS): string[] {
  const cleaned = text.replace(/\s+/g, ' ').trim();
  if (!cleaned) return [];
  if (cleaned.length <= maxChars) return [cleaned];

  const sentences = cleaned.split(/(?<=[.?!])\s+/).filter(Boolean);
  const chunks: string[] = [];
  let current = '';

  for (const s of sentences) {
    if (s.length > maxChars) {
      if (current) {
        chunks.push(current.trim());
        current = '';
      }
      const words = s.split(/\s+/);
      let wBuf = '';
      for (const w of words) {
        if (wBuf && wBuf.length + w.length + 1 > maxChars) {
          chunks.push(wBuf);
          wBuf = w;
        } else {
          wBuf = wBuf ? `${wBuf} ${w}` : w;
        }
      }
      if (wBuf) chunks.push(wBuf);
      continue;
    }
    if (!current) {
      current = s;
    } else if (current.length + s.length + 1 <= maxChars) {
      current = `${current} ${s}`;
    } else {
      chunks.push(current);
      current = s;
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

async function translateChunkGoogleFree(chunk: string): Promise<string> {
  const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=hi&dt=t&q=${encodeURIComponent(chunk)}`;
  const resp = await fetch(url, {
    method: 'GET',
    headers: {
      Accept: 'application/json',
      'User-Agent': 'Mozilla/5.0',
    },
    signal: AbortSignal.timeout(9000),
  });
  if (!resp.ok) {
    throw new Error(`Free translator HTTP ${resp.status}`);
  }
  const data = (await resp.json()) as unknown[];
  const segments = Array.isArray(data?.[0]) ? (data[0] as unknown[]) : [];
  const translated = segments
    .map((seg) => (Array.isArray(seg) && typeof seg[0] === 'string' ? seg[0] : ''))
    .join('')
    .replace(/\s+/g, ' ')
    .trim();
  if (!translated) {
    throw new Error('Free translator returned empty text');
  }
  return translated;
}

async function translateChunkMyMemoryFree(chunk: string): Promise<string> {
  const safeSlice = chunk.slice(0, 480);
  const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(safeSlice)}&langpair=en|hi`;
  const resp = await fetch(url, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(9000),
  });
  if (!resp.ok) {
    throw new Error(`MyMemory HTTP ${resp.status}`);
  }
  const data = (await resp.json()) as {
    responseData?: { translatedText?: string };
    responseStatus?: number;
  };
  const translated = (data?.responseData?.translatedText || '').replace(/\s+/g, ' ').trim();
  if (!translated || /MYMEMORY WARNING/i.test(translated)) {
    throw new Error('MyMemory returned empty or quota response');
  }
  return translated;
}

async function translateParagraphsWithFreeFallback(
  inputParagraphs: string[]
): Promise<{ paragraphs: string[][]; provider: 'google-free' | 'mymemory-free'; model: string }> {
  // Batch paragraphs cleanly with newline markers while keeping every request strictly < 1200 chars
  const SEP = ' ||| ';
  const groups: Array<{ indices: number[]; joined: string }> = [];
  let curIndices: number[] = [];
  let curParts: string[] = [];

  for (let i = 0; i < inputParagraphs.length; i += 1) {
    const p = inputParagraphs[i].trim();
    if (!p) continue;

    if (p.length > FREE_CHUNK_MAX_CHARS) {
      if (curIndices.length > 0) {
        groups.push({ indices: curIndices, joined: curParts.join(SEP) });
        curIndices = [];
        curParts = [];
      }
      groups.push({ indices: [i], joined: p });
      continue;
    }

    const candidateLen =
      curParts.length === 0 ? p.length : curParts.join(SEP).length + SEP.length + p.length;

    if (candidateLen > FREE_CHUNK_MAX_CHARS && curIndices.length > 0) {
      groups.push({ indices: curIndices, joined: curParts.join(SEP) });
      curIndices = [i];
      curParts = [p];
    } else {
      curIndices.push(i);
      curParts.push(p);
    }
  }
  if (curIndices.length > 0) {
    groups.push({ indices: curIndices, joined: curParts.join(SEP) });
  }

  const outMap = new Map<number, string>();
  let usedProvider: 'google-free' | 'mymemory-free' = 'google-free';

  for (const g of groups) {
    const chunks = splitIntoChunksUnderLimit(g.joined, FREE_CHUNK_MAX_CHARS);
    const translatedChunks: string[] = [];

    for (const chunk of chunks) {
      try {
        translatedChunks.push(await translateChunkGoogleFree(chunk));
      } catch {
        // Secondary zero-key fallback if translate.googleapis.com ever blocks/times out
        usedProvider = 'mymemory-free';
        const subChunks = splitIntoChunksUnderLimit(chunk, 450);
        const subTranslated: string[] = [];
        for (const sc of subChunks) {
          subTranslated.push(await translateChunkMyMemoryFree(sc));
        }
        translatedChunks.push(subTranslated.join(' '));
      }
    }

    const merged = translatedChunks.join(' ').trim();
    if (g.indices.length === 1) {
      outMap.set(g.indices[0], merged);
    } else {
      const splitParts = merged.split(/\s*\|\|\|\s*/);
      if (splitParts.length === g.indices.length) {
        g.indices.forEach((pIdx, pos) => {
          outMap.set(pIdx, (splitParts[pos] || '').trim());
        });
      } else {
        // Fallback: keep paragraphs intact individually if separator count differed
        g.indices.forEach((pIdx) => {
          outMap.set(pIdx, '');
        });
        outMap.set(g.indices[0], merged.replace(/\s*\|\|\|\s*/g, ' '));
      }
    }
  }

  const paragraphs: string[][] = [];
  for (let i = 0; i < inputParagraphs.length; i += 1) {
    const txt = (outMap.get(i) || '').trim();
    if (!txt) continue;
    const sents = splitHindiSentences(txt);
    if (sents.length > 0) paragraphs.push(sents);
  }

  if (paragraphs.length === 0) {
    throw new Error('Free Hindi translation returned no readable sentences.');
  }

  return {
    paragraphs,
    provider: usedProvider,
    model: usedProvider === 'google-free' ? 'google-translate-free' : 'mymemory-free',
  };
}

function sanitizeOutputSentences(raw: unknown): string[][] {
  if (!raw || typeof raw !== 'object') return [];
  const obj = raw as { paragraphs?: unknown; sentences?: unknown };

  if (Array.isArray(obj.paragraphs)) {
    const cleanedParagraphs: string[][] = [];
    for (const para of obj.paragraphs) {
      if (Array.isArray(para)) {
        const sents = para
          .map((s) => (typeof s === 'string' ? s.trim() : ''))
          .filter(Boolean);
        if (sents.length > 0) cleanedParagraphs.push(sents);
      } else if (typeof para === 'string' && para.trim()) {
        cleanedParagraphs.push([para.trim()]);
      } else if (para && typeof para === 'object' && Array.isArray((para as { sentences?: unknown }).sentences)) {
        const sents = ((para as { sentences: unknown[] }).sentences)
          .map((s) => (typeof s === 'string' ? s.trim() : ''))
          .filter(Boolean);
        if (sents.length > 0) cleanedParagraphs.push(sents);
      }
    }
    if (cleanedParagraphs.length > 0) return cleanedParagraphs;
  }

  if (Array.isArray(obj.sentences)) {
    const sents = obj.sentences
      .map((s) => (typeof s === 'string' ? s.trim() : ''))
      .filter(Boolean);
    if (sents.length > 0) return [sents];
  }

  return [];
}

const HINDI_SYSTEM_INSTRUCTION = `You are a warm, skilled Indian audiobook narrator and translator converting English PDF book or recipe pages into fluid, natural, conversational spoken Hindi (Devanagari script).

Rules:
1. Sound like a friendly human storyteller reading aloud — warm, clear, natural everyday Hindi. NEVER use stiff, archaic, or robotic dictionary words.
2. For recipes, culinary guides, or instructional books, keep familiar terms, measurements, and temperatures effortless to understand when spoken aloud (for example: "1 कप", "2 बड़े चम्मच", "180 डिग्री सेल्सियस", "बटर", "ओवन", "प्रीहीट करें", "मिक्स करें").
3. Preserve every fact, number, ingredient, heading, and step in the exact original order without adding commentary, introductions, or meta text like "यहाँ अनुवाद है".
4. Break long sentences into crisp, natural speaking sentences (roughly 10 to 25 words each) ending cleanly with "।", "?", or "!" so voice synthesis flows smoothly without breath cut-offs.
5. Group the translated sentences into paragraphs mirroring the input paragraph array order.
6. Skip stray page numbers, headers/footers, or broken OCR symbols.
7. Return strictly valid JSON matching the requested schema.`;

async function translateWithGemini(
  ai: GoogleGenAI,
  inputParagraphs: string[],
  safeBookTitle: string,
  safePageNumber: number | null
): Promise<{ paragraphs: string[][]; model: string }> {
  const contextLine = safeBookTitle
    ? `Book: "${safeBookTitle}"${safePageNumber ? ` (Page ${safePageNumber})` : ''}\n\n`
    : '';

  const userPrompt = `${contextLine}Translate the following ordered English paragraphs into warm, natural, conversational spoken Hindi (Devanagari script) suitable for an audiobook narrator.\n\nInput paragraphs (JSON array):\n${JSON.stringify(
    inputParagraphs
  )}`;

  const modelName = 'gemini-helium';
  let rawJson = '';
  let lastErr: unknown = null;

  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const interaction = await ai.interactions.create({
        model: modelName,
        input: userPrompt,
        system_instruction: HINDI_SYSTEM_INSTRUCTION,
        store: false,
        generation_config: { thinking_level: 'low' },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              paragraphs: {
                type: 'array',
                description:
                  'Translated paragraphs matching the original input order; each item contains an array of short spoken Hindi sentences.',
                items: {
                  type: 'object',
                  properties: {
                    sentences: {
                      type: 'array',
                      items: { type: 'string' },
                      description: 'Short, natural conversational Hindi sentences ready to read aloud.',
                    },
                  },
                  required: ['sentences'],
                },
              },
            },
            required: ['paragraphs'],
          },
        },
      });
      rawJson = (interaction.output_text || '').trim();
      lastErr = null;
      break;
    } catch (err) {
      lastErr = err;
      const status = extractRetryableStatus(err);
      if (status === 400 || status === 401 || status === 403 || status === 404 || status === 429) {
        break;
      }
      if (attempt === 0) {
        await new Promise((r) => setTimeout(r, 350));
      }
    }
  }

  if (lastErr) throw lastErr;
  if (!rawJson) throw new Error('Gemini returned empty response');

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    const stripped = rawJson
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/, '')
      .trim();
    parsed = JSON.parse(stripped);
  }

  const paragraphs = sanitizeOutputSentences(parsed);
  if (paragraphs.length === 0) {
    throw new Error('Could not parse Hindi paragraphs from Gemini response');
  }
  return { paragraphs, model: modelName };
}

function checkStudioRateLimit(ip: string): boolean {
  const now = Date.now();
  const prev = studioIpBuckets.get(ip) || [];
  const fresh = prev.filter((ts) => now - ts < RATE_LIMIT_WINDOW_MS);
  if (fresh.length >= STUDIO_RATE_LIMIT_MAX_PER_IP) {
    studioIpBuckets.set(ip, fresh);
    return false;
  }
  fresh.push(now);
  studioIpBuckets.set(ip, fresh);
  if (studioIpBuckets.size > 500) {
    const oldestKey = studioIpBuckets.keys().next().value;
    if (oldestKey) studioIpBuckets.delete(oldestKey);
  }
  return true;
}

function readStudioAudioCache(key: string): StudioAudioCacheEntry | null {
  const entry = studioAudioCache.get(key);
  if (!entry) return null;
  if (Date.now() - entry.cachedAtMs > CACHE_TTL_MS) {
    studioAudioCache.delete(key);
    studioCacheTotalBytes = Math.max(0, studioCacheTotalBytes - entry.byteLength);
    return null;
  }
  studioAudioCache.delete(key);
  studioAudioCache.set(key, entry);
  return entry;
}

function writeStudioAudioCache(key: string, entry: StudioAudioCacheEntry): void {
  const existing = studioAudioCache.get(key);
  if (existing) {
    studioCacheTotalBytes = Math.max(0, studioCacheTotalBytes - existing.byteLength);
    studioAudioCache.delete(key);
  }
  if (entry.byteLength > 12 * 1024 * 1024) return; // skip single clips > 12 MB
  studioAudioCache.set(key, entry);
  studioCacheTotalBytes += entry.byteLength;
  while (
    studioAudioCache.size > MAX_STUDIO_CACHE_ENTRIES ||
    studioCacheTotalBytes > MAX_STUDIO_CACHE_BYTES
  ) {
    const oldestKey = studioAudioCache.keys().next().value;
    if (!oldestKey) break;
    const old = studioAudioCache.get(oldestKey);
    if (old) studioCacheTotalBytes = Math.max(0, studioCacheTotalBytes - old.byteLength);
    studioAudioCache.delete(oldestKey);
  }
}

function wrapPcm24kMonoToWav(pcmBuffer: Buffer, sampleRate = 24000): Buffer {
  const header = Buffer.alloc(44);
  const channels = 1;
  const bitsPerSample = 16;
  const byteRate = (sampleRate * channels * bitsPerSample) / 8;
  const blockAlign = (channels * bitsPerSample) / 8;

  header.write('RIFF', 0);
  header.writeUInt32LE(36 + pcmBuffer.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20); // PCM
  header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write('data', 36);
  header.writeUInt32LE(pcmBuffer.length, 40);
  return Buffer.concat([header, pcmBuffer]);
}

function splitScriptIntoTtsChunks(text: string, maxChars = TTS_SINGLE_SHOT_MAX_CHARS): string[] {
  const cleaned = text.replace(/\n{3,}/g, '\n\n').trim();
  if (!cleaned) return [];
  if (cleaned.length <= maxChars) return [cleaned];

  const blocks = cleaned.split(/\n{2,}/).filter(Boolean);
  const chunks: string[] = [];
  let buf = '';
  for (const b of blocks) {
    if (b.length > maxChars) {
      if (buf) {
        chunks.push(buf.trim());
        buf = '';
      }
      const subParts = splitIntoChunksUnderLimit(b, maxChars);
      chunks.push(...subParts);
      continue;
    }
    if (!buf) buf = b;
    else if (buf.length + b.length + 2 <= maxChars) buf = `${buf}\n\n${b}`;
    else {
      chunks.push(buf.trim());
      buf = b;
    }
  }
  if (buf.trim()) chunks.push(buf.trim());
  return chunks;
}

async function synthesizeStudioWavWithGemini(params: {
  audioAi: GoogleGenAI;
  scriptText: string;
  language: AudiobookLang;
  style: NarratorStyle;
}): Promise<{ wavBuffer: Buffer; voice: string; mimeType: string; model: string }> {
  const preset = STUDIO_VOICE_PRESETS[params.style];
  const stylePrompt =
    params.language === 'hi' ? preset.hiStylePrompt : preset.enStylePrompt;
  const langTag = params.language === 'hi' ? 'hi-IN' : 'en-IN';
  const chunks = splitScriptIntoTtsChunks(params.scriptText, TTS_SINGLE_SHOT_MAX_CHARS);

  if (chunks.length === 0) {
    throw new Error('No narration script text available to synthesize.');
  }

  // Single-shot unary request: returns a complete RIFF WAV (24kHz mono 16-bit) directly
  if (chunks.length === 1) {
    const interaction = await params.audioAi.interactions.create({
      model: TTS_MODEL_NAME,
      input: [
        {
          type: 'text',
          text: chunks[0],
          annotations: [
            {
              type: 'speech_metadata',
              style: stylePrompt,
            },
          ],
        },
      ],
      response_format: { type: 'audio' },
      generation_config: {
        speech_config: [
          {
            language: langTag,
            voice: preset.voice,
          },
        ],
      },
      store: false,
    });

    const audioOut = interaction.output_audio;
    if (!audioOut?.data) {
      throw new Error('Gemini TTS did not return audio data.');
    }
    const wavBuffer = Buffer.from(audioOut.data, 'base64');
    if (wavBuffer.length < 128) {
      throw new Error('Gemini TTS returned an empty audio buffer.');
    }
    return {
      wavBuffer,
      voice: preset.voice,
      mimeType: audioOut.mime_type || 'audio/wav',
      model: TTS_MODEL_NAME,
    };
  }

  // Multi-chunk long page: request headerless L16 PCM so clips join seamlessly with zero clicks
  const pcmParts: Buffer[] = [];
  for (const chunk of chunks) {
    const interaction = await params.audioAi.interactions.create({
      model: TTS_MODEL_NAME,
      input: [
        {
          type: 'text',
          text: chunk,
          annotations: [
            {
              type: 'speech_metadata',
              style: stylePrompt,
            },
          ],
        },
      ],
      response_format: {
        type: 'audio',
        mime_type: 'audio/l16',
        sample_rate: 24000,
      },
      generation_config: {
        speech_config: [
          {
            language: langTag,
            voice: preset.voice,
          },
        ],
      },
      store: false,
    });

    const audioOut = interaction.output_audio;
    if (!audioOut?.data) {
      throw new Error('Gemini TTS returned empty audio chunk.');
    }
    pcmParts.push(Buffer.from(audioOut.data, 'base64'));
    // Add ~280ms natural breath silence between stitched chunks (24000 samples/sec * 2 bytes)
    pcmParts.push(Buffer.alloc(Math.floor(24000 * 0.28) * 2));
  }

  const wavBuffer = wrapPcm24kMonoToWav(Buffer.concat(pcmParts), 24000);
  return {
    wavBuffer,
    voice: preset.voice,
    mimeType: 'audio/wav',
    model: TTS_MODEL_NAME,
  };
}

export function createAudiobookRouter(): Router {
  const router = express.Router();

  // Lightweight capability check — never exposes secrets
  router.get('/status', (_req: Request, res: Response) => {
    const studioConfigured = Boolean(getConfiguredGeminiKey());
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      ok: true,
      studioConfigured,
      ttsModel: TTS_MODEL_NAME,
      voices: {
        storyteller: STUDIO_VOICE_PRESETS.storyteller.voice,
        calm: STUDIO_VOICE_PRESETS.calm.voice,
      },
    });
  });

  // Studio-Grade AI Hindi/English Audiobook WAV synthesis (with smart LRU cache & zero-cost fallback flag)
  router.post(
    '/synthesize-studio',
    express.json({ limit: '160kb' }),
    async (req: Request, res: Response) => {
      try {
        const ai = getGeminiClient();
        const audioAi = getAudioAiClient();
        if (!ai || !audioAi) {
          res.status(200).json({
            ok: false,
            configured: false,
            fallbackToBrowser: true,
            reason: 'no_api_key',
          });
          return;
        }

        const ip = getClientIp(req);
        if (!checkStudioRateLimit(ip)) {
          res.status(429).json({
            ok: false,
            configured: true,
            fallbackToBrowser: true,
            error: 'Studio voice rate limit reached. Switching to neural voice for now.',
          });
          return;
        }

        const body = (req.body || {}) as {
          text?: unknown;
          paragraphs?: unknown;
          language?: unknown;
          style?: unknown;
          scriptAlreadyTranslated?: unknown;
          bookTitle?: unknown;
          pageNumber?: unknown;
        };

        const language: AudiobookLang = body.language === 'en' ? 'en' : 'hi';
        const style: NarratorStyle = body.style === 'calm' ? 'calm' : 'storyteller';
        const scriptAlreadyTranslated = body.scriptAlreadyTranslated === true;

        let inputParagraphs: string[] = [];
        if (Array.isArray(body.paragraphs)) {
          inputParagraphs = body.paragraphs
            .filter((p): p is string => typeof p === 'string')
            .map((p) => p.replace(/\s+/g, ' ').trim())
            .filter(Boolean)
            .slice(0, MAX_PARAGRAPHS);
        }
        if (inputParagraphs.length === 0 && typeof body.text === 'string') {
          const clean = body.text.replace(/\s+/g, ' ').trim();
          if (clean) inputParagraphs = [clean];
        }

        const joined = inputParagraphs.join('\n\n').trim();
        if (!joined) {
          res.status(400).json({
            ok: false,
            configured: true,
            fallbackToBrowser: false,
            error: 'No readable text provided for narration.',
          });
          return;
        }

        if (joined.length > MAX_TOTAL_CHARS) {
          res.status(400).json({
            ok: false,
            configured: true,
            fallbackToBrowser: true,
            error: `Page text exceeds ${MAX_TOTAL_CHARS} characters for studio audio.`,
          });
          return;
        }

        const safeBookTitle =
          typeof body.bookTitle === 'string'
            ? body.bookTitle.replace(/\s+/g, ' ').trim().slice(0, 120)
            : '';
        const safePageNumber =
          typeof body.pageNumber === 'number' && Number.isFinite(body.pageNumber)
            ? Math.max(1, Math.floor(body.pageNumber))
            : null;

        const cacheKey = crypto
          .createHash('sha256')
          .update(`studio-tts-v1|${language}|${style}|${scriptAlreadyTranslated ? 'hi-raw' : 'src'}|${joined}`)
          .digest('hex');

        const cached = readStudioAudioCache(cacheKey);
        if (cached) {
          res.json({
            ok: true,
            configured: true,
            cached: true,
            provider: 'gemini-studio',
            model: cached.model,
            voice: cached.voice,
            style: cached.style,
            mimeType: cached.mimeType,
            audioBase64: cached.audioBase64,
            scriptParagraphs: cached.scriptParagraphs,
          });
          return;
        }

        // Step 1: Produce expressive Hindi script (skip translation if English or already Hindi)
        let scriptParagraphs: string[][] = inputParagraphs.map((p) => [p]);
        if (language === 'hi' && !scriptAlreadyTranslated) {
          const transKey = crypto
            .createHash('sha256')
            .update(`hi-v2|${joined}`)
            .digest('hex');
          const cachedTrans = readCache(transKey);
          if (cachedTrans && cachedTrans.paragraphs.length > 0) {
            scriptParagraphs = cachedTrans.paragraphs;
          } else {
            try {
              const gemTrans = await translateWithGemini(
                ai,
                inputParagraphs,
                safeBookTitle,
                safePageNumber
              );
              scriptParagraphs = gemTrans.paragraphs;
              writeCache(transKey, {
                paragraphs: gemTrans.paragraphs,
                sentences: gemTrans.paragraphs.flat(),
                model: gemTrans.model,
                provider: 'gemini',
                cachedAtMs: Date.now(),
              });
            } catch (trErr) {
              console.warn(
                'Gemini translation step failed in studio route, trying free fallback before TTS:',
                trErr instanceof Error ? trErr.message : String(trErr)
              );
              const fb = await translateParagraphsWithFreeFallback(inputParagraphs);
              scriptParagraphs = fb.paragraphs;
            }
          }
        }

        const spokenScript = scriptParagraphs
          .map((sents) => sents.join(' ').trim())
          .filter(Boolean)
          .join('\n\n');

        // Step 2: Generate studio-quality WAV via Gemini 3.8 Flash Lite TTS (v1beta)
        const ttsResult = await synthesizeStudioWavWithGemini({
          audioAi,
          scriptText: spokenScript,
          language,
          style,
        });

        const audioBase64 = ttsResult.wavBuffer.toString('base64');
        writeStudioAudioCache(cacheKey, {
          audioBase64,
          mimeType: ttsResult.mimeType,
          byteLength: ttsResult.wavBuffer.length,
          voice: ttsResult.voice,
          style,
          model: ttsResult.model,
          scriptParagraphs,
          cachedAtMs: Date.now(),
        });

        res.json({
          ok: true,
          configured: true,
          cached: false,
          provider: 'gemini-studio',
          model: ttsResult.model,
          voice: ttsResult.voice,
          style,
          mimeType: ttsResult.mimeType,
          audioBase64,
          scriptParagraphs,
        });
      } catch (err) {
        const status = extractRetryableStatus(err);
        const rawMsg = err instanceof Error ? err.message : 'Studio voice synthesis failed.';
        console.warn(`Studio TTS synthesis failed (HTTP ${status}), signaling fallback:`, rawMsg);
        res.status(200).json({
          ok: false,
          configured: true,
          fallbackToBrowser: true,
          status,
          error:
            status === 429
              ? 'Studio voice quota reached temporarily. Using Neural Voice fallback.'
              : 'Studio voice unavailable right now. Using Neural Voice fallback.',
        });
      }
    }
  );

  router.post(
    '/translate-hindi',
    express.json({ limit: '128kb' }),
    async (req: Request, res: Response) => {
      try {
        const ip = getClientIp(req);
        if (!checkRateLimit(ip)) {
          res.status(429).json({
            ok: false,
            error: 'Too many narration translation requests. Please wait a minute and try again.',
          });
          return;
        }

        const body = (req.body || {}) as {
          text?: unknown;
          paragraphs?: unknown;
          bookTitle?: unknown;
          pageNumber?: unknown;
        };

        let inputParagraphs: string[] = [];
        if (Array.isArray(body.paragraphs)) {
          inputParagraphs = body.paragraphs
            .filter((p): p is string => typeof p === 'string')
            .map((p) => p.replace(/\s+/g, ' ').trim())
            .filter(Boolean)
            .slice(0, MAX_PARAGRAPHS);
        }

        if (inputParagraphs.length === 0 && typeof body.text === 'string') {
          const clean = body.text.replace(/\s+/g, ' ').trim();
          if (clean) inputParagraphs = [clean];
        }

        const joined = inputParagraphs.join('\n\n').trim();
        if (!joined) {
          res.status(400).json({
            ok: false,
            error: 'No readable text was provided for this page.',
          });
          return;
        }

        if (joined.length > MAX_TOTAL_CHARS) {
          res.status(400).json({
            ok: false,
            error: `Page text is too long for a single narration request (max ${MAX_TOTAL_CHARS} characters).`,
          });
          return;
        }

        const safeBookTitle =
          typeof body.bookTitle === 'string'
            ? body.bookTitle.replace(/\s+/g, ' ').trim().slice(0, 120)
            : '';
        const safePageNumber =
          typeof body.pageNumber === 'number' && Number.isFinite(body.pageNumber)
            ? Math.max(1, Math.floor(body.pageNumber))
            : null;

        const cacheKey = crypto
          .createHash('sha256')
          .update(`hi-v2|${joined}`)
          .digest('hex');

        const geminiConfigured = Boolean(getConfiguredGeminiKey());
        const cached = readCache(cacheKey);
        if (cached) {
          res.json({
            ok: true,
            paragraphs: cached.paragraphs,
            sentences: cached.sentences,
            model: cached.model,
            provider: cached.provider,
            cached: true,
            geminiConfigured,
          });
          return;
        }

        // 1. Primary: Gemini AI (natural conversational Hindi) when GEMINI_API_KEY / VITE_GEMINI_API_KEY is available
        const ai = getGeminiClient();
        if (ai) {
          try {
            const gemResult = await translateWithGemini(
              ai,
              inputParagraphs,
              safeBookTitle,
              safePageNumber
            );
            const sentences = gemResult.paragraphs.flat();
            writeCache(cacheKey, {
              paragraphs: gemResult.paragraphs,
              sentences,
              model: gemResult.model,
              provider: 'gemini',
              cachedAtMs: Date.now(),
            });
            res.json({
              ok: true,
              paragraphs: gemResult.paragraphs,
              sentences,
              model: gemResult.model,
              provider: 'gemini',
              cached: false,
              geminiConfigured: true,
            });
            return;
          } catch (gemErr) {
            console.warn(
              'Gemini Hindi translation failed, falling back to free translator:',
              gemErr instanceof Error ? gemErr.message : String(gemErr)
            );
          }
        }

        // 2. Automatic zero-API-key fallback: Google Translate free endpoint -> MyMemory fallback
        const fallbackResult = await translateParagraphsWithFreeFallback(inputParagraphs);
        const sentences = fallbackResult.paragraphs.flat();

        writeCache(cacheKey, {
          paragraphs: fallbackResult.paragraphs,
          sentences,
          model: fallbackResult.model,
          provider: fallbackResult.provider,
          cachedAtMs: Date.now(),
        });

        res.json({
          ok: true,
          paragraphs: fallbackResult.paragraphs,
          sentences,
          model: fallbackResult.model,
          provider: fallbackResult.provider,
          cached: false,
          geminiConfigured,
        });
      } catch (err) {
        const rawMsg = err instanceof Error ? err.message : 'Hindi translation failed.';
        console.error('Audiobook Hindi translation error (all providers):', rawMsg);
        res.status(502).json({
          ok: false,
          error: 'Unable to translate this page to Hindi right now. Please try again or switch to English.',
        });
      }
    }
  );

  return router;
}
