import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import {
  AlertCircle,
  BookOpen,
  Captions,
  ChevronRight,
  Feather,
  Headphones,
  Loader2,
  Lock,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Sparkles,
  Volume2,
  Wind,
  X,
} from 'lucide-react';
import {
  type AudiobookSentenceItem,
  buildSentenceItemsFromParagraphs,
  extractOrderedPageParagraphs,
  readCachedHindiPage,
  saveCachedHindiPage,
} from '../../utils/audiobookText';
import {
  type AudiobookNarratorStyle,
  base64ToAudioBlob,
  readCachedStudioAudio,
  saveCachedStudioAudio,
} from '../../utils/audiobookCache';

export type AudioBookLanguage = 'hi' | 'en';
export type AudioBookSpeed = 0.85 | 1 | 1.2 | 1.5;

const SPEED_OPTIONS: AudioBookSpeed[] = [0.85, 1, 1.2, 1.5];
const LS_LANG_KEY = 'oms_audiobook_lang_v1';
const LS_SPEED_KEY = 'oms_audiobook_speed_v1';
const LS_AUTOFLIP_KEY = 'oms_audiobook_autoflip_v1';
const LS_SCRIPT_KEY = 'oms_audiobook_script_open_v1';
const LS_STYLE_KEY = 'oms_audiobook_style_v1';
const LS_VOICE_PREFIX = 'oms_audiobook_voice_v1_';

interface NarratorProsodyProfile {
  basePitch: number;
  rateFactor: number;
  pauseCommaMs: number;
  pauseSentenceMs: number;
  pauseParagraphMs: number;
}

const PROSODY_PROFILES: Record<AudiobookNarratorStyle, NarratorProsodyProfile> = {
  storyteller: {
    basePitch: 1.04,
    rateFactor: 0.95,
    pauseCommaMs: 170,
    pauseSentenceMs: 410,
    pauseParagraphMs: 630,
  },
  calm: {
    basePitch: 0.98,
    rateFactor: 0.88,
    pauseCommaMs: 240,
    pauseSentenceMs: 530,
    pauseParagraphMs: 780,
  },
};

interface StudioPageTrack {
  pageNumber: number;
  url: string;
  voice: string;
  cached: boolean;
  startSentenceIdx: number;
  endSentenceIdx: number; // inclusive
}

interface AudioBookMiniPlayerProps {
  open: boolean;
  onClose: () => void;
  bookId: string;
  bookTitle: string;
  pdfDoc: PDFDocumentProxy | null;
  visiblePageNumbers: number[];
  freeVisiblePageNumbers: number[];
  canGoNext: boolean;
  onAutoFlipNext: () => void;
  isVideoPlaying: boolean;
  onSpeakingChange?: (speaking: boolean) => void;
  /** Optional adapter for EPUB books (returns ordered paragraphs for the given virtual page/chapter number). */
  externalTextProvider?: (pageNumber: number) => Promise<string[]>;
  /** Optional token that changes when the visible EPUB spread changes within the same chapter. */
  externalSpreadToken?: string;
}

interface SpokenClause {
  text: string;
  pauseType: 'comma' | 'sentence';
  pitch: number;
}

function splitIntoSpokenClauses(rawSentence: string, basePitch: number): SpokenClause[] {
  const cleaned = rawSentence.replace(/\s+/g, ' ').trim();
  if (!cleaned) return [];

  const parts = cleaned
    .split(/(?<=[।?!,])\s+|(?<!\d)\.(?=\s+|$)/)
    .map((p) => p.trim())
    .filter(Boolean);

  const rawClauses: string[] = [];
  let cursor = 0;
  for (const part of parts) {
    const idx = cleaned.indexOf(part, cursor);
    if (idx >= 0) {
      const endPos = idx + part.length;
      const nextChar = cleaned[endPos];
      const withPunct =
        nextChar === '.' || nextChar === '।' || nextChar === '?' || nextChar === '!' || nextChar === ','
          ? `${part}${nextChar}`
          : part;
      rawClauses.push(withPunct.trim());
      cursor = endPos + (withPunct.length > part.length ? 1 : 0);
    } else {
      rawClauses.push(part);
    }
  }

  const finalClauses = rawClauses.length > 0 ? rawClauses : [cleaned];
  return finalClauses
    .map((text, idx) => {
      const isLast = idx === finalClauses.length - 1;
      const isComma = text.endsWith(',');
      const isQuestion = text.endsWith('?');
      const isConcluding = isLast && (text.endsWith('।') || text.endsWith('.'));

      let pitch = basePitch;
      if (isQuestion) {
        pitch = Math.min(2, Number((basePitch + 0.05).toFixed(2)));
      } else if (isConcluding) {
        pitch = Math.max(0.5, Number((basePitch - 0.03).toFixed(2)));
      }

      return {
        text: isComma ? text.slice(0, -1).trim() : text,
        pauseType: (isComma && !isLast ? 'comma' : 'sentence') as SpokenClause['pauseType'],
        pitch,
      };
    })
    .filter((c) => c.text.length > 0);
}

/**
 * Exact Hindi voice ranking priority:
 * 1. "Swara" | "Madhur" | "Natural" | "Neural" (ultra-natural neural voices)
 * 2. "Google हिन्दी" (hi-IN)
 * 3. Any other hi-IN voice (then other hi* / Hindi-named voices)
 */
function scoreHindiVoice(voice: SpeechSynthesisVoice): number {
  const lang = (voice.lang || '').toLowerCase();
  const name = (voice.name || '').toLowerCase();
  const isHindiLang = lang === 'hi-in' || lang === 'hi_in' || lang.startsWith('hi');
  const isHindiName =
    name.includes('hindi') ||
    name.includes('हिन्दी') ||
    name.includes('हिंदी') ||
    name.includes('swara') ||
    name.includes('madhur') ||
    name.includes('kalpana') ||
    name.includes('hemant') ||
    name.includes('lekha');

  if (!isHindiLang && !isHindiName) return -1;

  if (
    name.includes('swara') ||
    name.includes('madhur') ||
    name.includes('natural') ||
    name.includes('neural')
  ) {
    let score = 300;
    if (name.includes('swara')) score += 25;
    if (name.includes('madhur')) score += 20;
    if (name.includes('online')) score += 10;
    if (lang === 'hi-in' || lang === 'hi_in') score += 15;
    return score;
  }

  if (
    name.includes('google') &&
    (name.includes('हिन्दी') || name.includes('hindi') || lang === 'hi-in' || lang === 'hi_in')
  ) {
    return 220;
  }

  let score = lang === 'hi-in' || lang === 'hi_in' ? 120 : 80;
  if (name.includes('kalpana') || name.includes('hemant') || name.includes('lekha')) score += 15;
  if (!voice.localService) score += 8;
  return score;
}

function scoreEnglishVoice(voice: SpeechSynthesisVoice): number {
  const lang = (voice.lang || '').toLowerCase();
  const name = (voice.name || '').toLowerCase();
  if (!lang.startsWith('en')) return -1;

  if (name.includes('natural') || name.includes('neural') || name.includes('neerja') || name.includes('aria')) {
    let score = 300;
    if (lang === 'en-in') score += 30;
    else if (lang === 'en-gb') score += 22;
    else if (lang === 'en-us') score += 20;
    if (name.includes('online')) score += 10;
    return score;
  }

  if (name.includes('google')) {
    let score = 200;
    if (name.includes('uk english female') || name.includes('us english')) score += 20;
    if (lang === 'en-in') score += 25;
    return score;
  }

  let score = lang === 'en-in' ? 130 : lang === 'en-gb' ? 115 : lang === 'en-us' ? 110 : 80;
  if (name.includes('samantha') || name.includes('karen') || name.includes('daniel')) score += 15;
  if (!voice.localService) score += 8;
  return score;
}

function getRankedVoices(
  voices: SpeechSynthesisVoice[],
  lang: AudioBookLanguage
): SpeechSynthesisVoice[] {
  return voices
    .map((voice) => ({
      voice,
      score: lang === 'hi' ? scoreHindiVoice(voice) : scoreEnglishVoice(voice),
    }))
    .filter((entry) => entry.score >= 0)
    .sort((a, b) => b.score - a.score)
    .map((entry) => entry.voice);
}

function formatVoiceShortName(voice: SpeechSynthesisVoice | null): string {
  if (!voice) return '';
  return voice.name
    .replace(/^Microsoft\s+/i, '')
    .replace(/\s*Online\s*\(Natural\)\s*/i, ' Natural ')
    .replace(/\s*-\s*Hindi\s*\(India\)/i, '')
    .replace(/\s*-\s*English\s*\(.*\)/i, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 32);
}

function formatVoiceOptionLabel(voice: SpeechSynthesisVoice): string {
  const n = voice.name.toLowerCase();
  const base = formatVoiceShortName(voice);
  const hints: string[] = [];
  if (
    n.includes('swara') ||
    n.includes('kalpana') ||
    n.includes('lekha') ||
    n.includes('neerja') ||
    n.includes('aria') ||
    n.includes('samantha') ||
    n.includes('female')
  ) {
    hints.push('Female');
  } else if (
    n.includes('madhur') ||
    n.includes('hemant') ||
    n.includes('daniel') ||
    n.includes('prabhat') ||
    n.includes('male')
  ) {
    hints.push('Male');
  }
  if ((n.includes('natural') || n.includes('neural')) && !base.toLowerCase().includes('natural')) {
    hints.push('Natural');
  }
  return hints.length > 0 ? `${base} (${hints.join(' · ')})` : base;
}

function readSavedVoiceUri(lang: AudioBookLanguage): string {
  try {
    return window.localStorage.getItem(`${LS_VOICE_PREFIX}${lang}`) || '';
  } catch {
    return '';
  }
}

function writeSavedVoiceUri(lang: AudioBookLanguage, uri: string): void {
  try {
    if (uri) window.localStorage.setItem(`${LS_VOICE_PREFIX}${lang}`, uri);
    else window.localStorage.removeItem(`${LS_VOICE_PREFIX}${lang}`);
  } catch {
    // ignore
  }
}

function isNeuralEdgeVoice(voice: SpeechSynthesisVoice | null): boolean {
  if (!voice) return false;
  const n = voice.name.toLowerCase();
  return n.includes('natural') || n.includes('neural') || n.includes('swara') || n.includes('madhur');
}

export function AudioBookMiniPlayer({
  open,
  onClose,
  bookId,
  bookTitle,
  pdfDoc,
  visiblePageNumbers,
  freeVisiblePageNumbers,
  canGoNext,
  onAutoFlipNext,
  isVideoPlaying,
  onSpeakingChange,
  externalTextProvider,
  externalSpreadToken,
}: AudioBookMiniPlayerProps) {
  const [language, setLanguage] = useState<AudioBookLanguage>(() => {
    try {
      const saved = window.localStorage.getItem(LS_LANG_KEY);
      return saved === 'en' ? 'en' : 'hi';
    } catch {
      return 'hi';
    }
  });

  const [narratorStyle, setNarratorStyle] = useState<AudiobookNarratorStyle>(() => {
    try {
      return window.localStorage.getItem(LS_STYLE_KEY) === 'calm' ? 'calm' : 'storyteller';
    } catch {
      return 'storyteller';
    }
  });

  const [speed, setSpeed] = useState<AudioBookSpeed>(() => {
    try {
      const saved = Number(window.localStorage.getItem(LS_SPEED_KEY));
      if (saved === 0.85 || saved === 1 || saved === 1.2 || saved === 1.5) return saved;
    } catch {
      // ignore
    }
    return 1;
  });

  const [autoFlip, setAutoFlip] = useState<boolean>(() => {
    try {
      const saved = window.localStorage.getItem(LS_AUTOFLIP_KEY);
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });

  const [scriptOpen, setScriptOpen] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(LS_SCRIPT_KEY) === 'true';
    } catch {
      return false;
    }
  });

  // null = checking, true = Gemini Studio TTS available, false = zero-cost Neural fallback
  const [studioConfigured, setStudioConfigured] = useState<boolean | null>(null);
  const [activeEngine, setActiveEngine] = useState<'studio' | 'neural'>('neural');
  const [studioVoiceLabel, setStudioVoiceLabel] = useState<string>('');
  const [studioFromCache, setStudioFromCache] = useState<boolean>(false);

  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [preferredVoiceUris, setPreferredVoiceUris] = useState<{ hi: string; en: string }>(() => ({
    hi: readSavedVoiceUri('hi'),
    en: readSavedVoiceUri('en'),
  }));
  const [sentences, setSentences] = useState<AudiobookSentenceItem[]>([]);
  const [currentIdx, setCurrentIdx] = useState<number>(0);
  const [isSpeaking, setIsSpeaking] = useState<boolean>(false);
  const [isPreparing, setIsPreparing] = useState<boolean>(false);
  const [statusLabel, setStatusLabel] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [speechSupported, setSpeechSupported] = useState<boolean>(true);
  const [studioProgressPct, setStudioProgressPct] = useState<number>(0);

  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const studioTracksRef = useRef<StudioPageTrack[]>([]);
  const studioTrackIdxRef = useRef<number>(0);
  const studioUrlsToRevokeRef = useRef<string[]>([]);
  const activeEngineRef = useRef<'studio' | 'neural'>('neural');
  const studioConfiguredRef = useRef<boolean | null>(null);
  const narratorStyleRef = useRef<AudiobookNarratorStyle>(narratorStyle);

  const utteranceTokenRef = useRef<number>(0);
  const microDelayTimerRef = useRef<number | null>(null);
  const pauseTimerRef = useRef<number | null>(null);
  const autoFlipWaitTimerRef = useRef<number | null>(null);
  const pendingAutoPlayRef = useRef<boolean>(false);
  const isSpeakingRef = useRef<boolean>(false);
  const speedRef = useRef<AudioBookSpeed>(speed);
  const languageRef = useRef<AudioBookLanguage>(language);
  const autoFlipRef = useRef<boolean>(autoFlip);
  const canGoNextRef = useRef<boolean>(canGoNext);
  const sentencesRef = useRef<AudiobookSentenceItem[]>([]);
  const onAutoFlipNextRef = useRef(onAutoFlipNext);
  const activeSentenceElRef = useRef<HTMLButtonElement | null>(null);
  const fetchAbortRef = useRef<AbortController | null>(null);
  const lastSpreadKeyRef = useRef<string>('');

  speedRef.current = speed;
  languageRef.current = language;
  autoFlipRef.current = autoFlip;
  canGoNextRef.current = canGoNext;
  sentencesRef.current = sentences;
  onAutoFlipNextRef.current = onAutoFlipNext;
  activeEngineRef.current = activeEngine;
  studioConfiguredRef.current = studioConfigured;
  narratorStyleRef.current = narratorStyle;

  const spreadKey = useMemo(
    () =>
      `${bookId}:${visiblePageNumbers.join('-')}:${freeVisiblePageNumbers.join('-')}:${externalSpreadToken || ''}:${language}:${narratorStyle}`,
    [bookId, visiblePageNumbers, freeVisiblePageNumbers, externalSpreadToken, language, narratorStyle]
  );

  const extractSourceForPage = useCallback(
    async (pageNum: number): Promise<{ paragraphs: string[]; sentences: AudiobookSentenceItem[] }> => {
      if (externalTextProvider) {
        const rawParas = (await externalTextProvider(pageNum))
          .map((p) => p.replace(/\s+/g, ' ').trim())
          .filter(Boolean);
        return {
          paragraphs: rawParas,
          sentences: buildSentenceItemsFromParagraphs(pageNum, rawParas.map((p) => [p])),
        };
      }
      if (!pdfDoc) return { paragraphs: [], sentences: [] };
      return extractOrderedPageParagraphs(pdfDoc, pageNum);
    },
    [externalTextProvider, pdfDoc]
  );

  const isSpreadFullyProtected = visiblePageNumbers.length > 0 && freeVisiblePageNumbers.length === 0;
  const hasPartialLock =
    visiblePageNumbers.length > freeVisiblePageNumbers.length && freeVisiblePageNumbers.length > 0;

  const availableVoicesForLang = useMemo(
    () => getRankedVoices(voices, language),
    [voices, language]
  );

  const selectedVoice = useMemo(() => {
    const savedUri = preferredVoiceUris[language];
    if (savedUri) {
      const matched = availableVoicesForLang.find((v) => v.voiceURI === savedUri);
      if (matched) return matched;
    }
    return availableVoicesForLang[0] ?? null;
  }, [availableVoicesForLang, preferredVoiceUris, language]);

  const selectedVoiceRef = useRef<SpeechSynthesisVoice | null>(selectedVoice);
  selectedVoiceRef.current = selectedVoice;

  const missingHindiVoice =
    language === 'hi' && voices.length > 0 && getRankedVoices(voices, 'hi').length === 0;

  // Revoke any previously created object URLs cleanly to prevent memory leaks
  const clearStudioObjectUrls = useCallback(() => {
    for (const url of studioUrlsToRevokeRef.current) {
      try {
        URL.revokeObjectURL(url);
      } catch {
        // ignore
      }
    }
    studioUrlsToRevokeRef.current = [];
    studioTracksRef.current = [];
    studioTrackIdxRef.current = 0;
    setStudioProgressPct(0);
  }, []);

  // Persist user preferences
  useEffect(() => {
    try {
      window.localStorage.setItem(LS_LANG_KEY, language);
    } catch {
      // ignore
    }
  }, [language]);

  useEffect(() => {
    try {
      window.localStorage.setItem(LS_STYLE_KEY, narratorStyle);
    } catch {
      // ignore
    }
  }, [narratorStyle]);

  useEffect(() => {
    try {
      window.localStorage.setItem(LS_SPEED_KEY, String(speed));
    } catch {
      // ignore
    }
  }, [speed]);

  useEffect(() => {
    try {
      window.localStorage.setItem(LS_AUTOFLIP_KEY, String(autoFlip));
    } catch {
      // ignore
    }
  }, [autoFlip]);

  useEffect(() => {
    try {
      window.localStorage.setItem(LS_SCRIPT_KEY, String(scriptOpen));
    } catch {
      // ignore
    }
  }, [scriptOpen]);

  // Apply playbackRate live on Studio <audio> element with zero pitch distortion
  useEffect(() => {
    const audio = audioElRef.current;
    if (!audio) return;
    audio.playbackRate = speed;
    try {
      (audio as HTMLAudioElement & { preservesPitch?: boolean }).preservesPitch = true;
    } catch {
      // ignore
    }
  }, [speed]);

  // Probe server capability once when player opens
  useEffect(() => {
    if (!open || studioConfigured !== null) return;
    let cancelled = false;
    fetch('/api/audiobook/status', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { studioConfigured?: boolean } | null) => {
        if (cancelled) return;
        const configured = Boolean(data?.studioConfigured);
        setStudioConfigured(configured);
        studioConfiguredRef.current = configured;
      })
      .catch(() => {
        if (cancelled) return;
        setStudioConfigured(false);
        studioConfiguredRef.current = false;
      });
    return () => {
      cancelled = true;
    };
  }, [open, studioConfigured]);

  // Notify parent for Bottom Bar active icon indicator
  useEffect(() => {
    isSpeakingRef.current = isSpeaking;
    onSpeakingChange?.(isSpeaking);
  }, [isSpeaking, onSpeakingChange]);

  // Load browser speechSynthesis voices
  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      setSpeechSupported(false);
      return;
    }
    const synth = window.speechSynthesis;
    const loadVoices = () => {
      try {
        const list = synth.getVoices();
        if (list.length > 0) setVoices(list);
      } catch {
        // ignore
      }
    };
    loadVoices();
    synth.addEventListener?.('voiceschanged', loadVoices);
    return () => {
      synth.removeEventListener?.('voiceschanged', loadVoices);
    };
  }, []);

  const stopSpeechEngine = useCallback(() => {
    utteranceTokenRef.current += 1;
    if (microDelayTimerRef.current !== null) {
      window.clearTimeout(microDelayTimerRef.current);
      microDelayTimerRef.current = null;
    }
    if (pauseTimerRef.current !== null) {
      window.clearTimeout(pauseTimerRef.current);
      pauseTimerRef.current = null;
    }
    if (autoFlipWaitTimerRef.current !== null) {
      window.clearTimeout(autoFlipWaitTimerRef.current);
      autoFlipWaitTimerRef.current = null;
    }
    try {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    } catch {
      // ignore
    }
    const audio = audioElRef.current;
    if (audio) {
      try {
        audio.pause();
      } catch {
        // ignore
      }
    }
    setIsSpeaking(false);
  }, []);

  // Play a specific Studio WAV track index via HTML5 <audio>
  const playStudioTrack = useCallback((trackIdx: number, seekRatio = 0) => {
    const tracks = studioTracksRef.current;
    const track = tracks[trackIdx];
    const audio = audioElRef.current;
    if (!track || !audio) return;

    stopSpeechEngine();
    studioTrackIdxRef.current = trackIdx;
    setActiveEngine('studio');
    activeEngineRef.current = 'studio';
    setStudioVoiceLabel(track.voice || 'Studio');
    setStudioFromCache(track.cached);
    setErrorMsg(null);

    const sameSrc = audio.getAttribute('data-track-url') === track.url;
    if (!sameSrc) {
      audio.src = track.url;
      audio.setAttribute('data-track-url', track.url);
    }

    audio.playbackRate = speedRef.current;
    try {
      (audio as HTMLAudioElement & { preservesPitch?: boolean }).preservesPitch = true;
    } catch {
      // ignore
    }

    const startPlayback = () => {
      if (seekRatio > 0 && Number.isFinite(audio.duration) && audio.duration > 0) {
        try {
          audio.currentTime = Math.max(0, Math.min(audio.duration - 0.1, audio.duration * seekRatio));
        } catch {
          // ignore
        }
      } else if (!sameSrc) {
        try {
          audio.currentTime = 0;
        } catch {
          // ignore
        }
      }
      const p = audio.play();
      setIsSpeaking(true);
      if (p && typeof p.catch === 'function') {
        p.catch((err) => {
          console.warn('Studio audio play prevented:', err);
          setIsSpeaking(false);
          setStatusLabel('Tap Play to start studio audio');
        });
      }
    };

    if (seekRatio > 0 && (!Number.isFinite(audio.duration) || audio.duration === 0)) {
      const onLoaded = () => {
        audio.removeEventListener('loadedmetadata', onLoaded);
        startPlayback();
      };
      audio.addEventListener('loadedmetadata', onLoaded);
      audio.load();
    } else {
      startPlayback();
    }
  }, [stopSpeechEngine]);

  // Attach HTML5 <audio> event listeners for Studio playback syncing & auto-flip
  useEffect(() => {
    const audio = audioElRef.current;
    if (!audio) return;

    const handleTimeUpdate = () => {
      if (activeEngineRef.current !== 'studio') return;
      const track = studioTracksRef.current[studioTrackIdxRef.current];
      if (!track || !Number.isFinite(audio.duration) || audio.duration <= 0) return;

      const ratio = Math.max(0, Math.min(1, audio.currentTime / audio.duration));
      const span = Math.max(1, track.endSentenceIdx - track.startSentenceIdx + 1);
      const mappedIdx = Math.min(
        track.endSentenceIdx,
        track.startSentenceIdx + Math.floor(ratio * span)
      );
      setCurrentIdx(mappedIdx);

      const totalSentences = Math.max(1, sentencesRef.current.length);
      setStudioProgressPct(Math.min(100, Math.round(((mappedIdx + 1) / totalSentences) * 100)));
    };

    const handleEnded = () => {
      if (activeEngineRef.current !== 'studio') return;
      const nextTrackIdx = studioTrackIdxRef.current + 1;
      if (nextTrackIdx < studioTracksRef.current.length) {
        playStudioTrack(nextTrackIdx, 0);
        return;
      }

      if (autoFlipRef.current && canGoNextRef.current) {
        setIsSpeaking(false);
        pendingAutoPlayRef.current = true;
        setStatusLabel('Turning to next page…');
        autoFlipWaitTimerRef.current = window.setTimeout(() => {
          autoFlipWaitTimerRef.current = null;
          if (pendingAutoPlayRef.current) {
            onAutoFlipNextRef.current();
          }
        }, 340);
      } else {
        pendingAutoPlayRef.current = false;
        setIsSpeaking(false);
        setStudioProgressPct(100);
        setStatusLabel('Finished page');
      }
    };

    const handleError = () => {
      if (activeEngineRef.current !== 'studio') return;
      setIsSpeaking(false);
      setStatusLabel('Studio clip failed — tap Play for neural voice');
    };

    audio.addEventListener('timeupdate', handleTimeUpdate);
    audio.addEventListener('ended', handleEnded);
    audio.addEventListener('error', handleError);
    return () => {
      audio.removeEventListener('timeupdate', handleTimeUpdate);
      audio.removeEventListener('ended', handleEnded);
      audio.removeEventListener('error', handleError);
    };
  }, [playStudioTrack]);

  // Zero-cost Neural Fallback narration engine with Narrator Style prosody & breathing pauses
  const speakFromIndex = useCallback(
    (startIndex: number, listOverride?: AudiobookSentenceItem[]) => {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
        setSpeechSupported(false);
        return;
      }
      const list = listOverride ?? sentencesRef.current;
      if (!list.length) return;

      const idx = Math.max(0, Math.min(list.length - 1, startIndex));
      const item = list[idx];
      if (!item?.text) return;

      const profile = PROSODY_PROFILES[narratorStyleRef.current];
      const clauses = splitIntoSpokenClauses(item.text, profile.basePitch);
      if (!clauses.length) return;

      utteranceTokenRef.current += 1;
      const myToken = utteranceTokenRef.current;

      if (microDelayTimerRef.current !== null) {
        window.clearTimeout(microDelayTimerRef.current);
        microDelayTimerRef.current = null;
      }
      if (pauseTimerRef.current !== null) {
        window.clearTimeout(pauseTimerRef.current);
        pauseTimerRef.current = null;
      }

      const audio = audioElRef.current;
      if (audio) {
        try {
          audio.pause();
        } catch {
          // ignore
        }
      }

      const synth = window.speechSynthesis;
      try {
        synth.cancel();
      } catch {
        // ignore
      }

      setActiveEngine('neural');
      activeEngineRef.current = 'neural';
      setCurrentIdx(idx);
      setIsSpeaking(true);
      setErrorMsg(null);

      const speakClause = (clauseIdx: number) => {
        if (utteranceTokenRef.current !== myToken) return;
        const clause = clauses[clauseIdx];
        if (!clause) return;

        const utterance = new SpeechSynthesisUtterance(clause.text);
        const voice = selectedVoiceRef.current;
        if (voice) {
          utterance.voice = voice;
          utterance.lang = voice.lang;
        } else {
          utterance.lang = languageRef.current === 'hi' ? 'hi-IN' : 'en-IN';
        }

        utterance.rate = Math.max(
          0.5,
          Math.min(2, Number((speedRef.current * profile.rateFactor).toFixed(3)))
        );
        utterance.pitch = clause.pitch;
        utterance.volume = 1.0;

        utterance.onend = () => {
          if (utteranceTokenRef.current !== myToken) return;

          if (clauseIdx + 1 < clauses.length) {
            const waitMs =
              clause.pauseType === 'comma' ? profile.pauseCommaMs : profile.pauseSentenceMs;
            pauseTimerRef.current = window.setTimeout(() => {
              pauseTimerRef.current = null;
              speakClause(clauseIdx + 1);
            }, waitMs);
            return;
          }

          const activeList = listOverride ?? sentencesRef.current;
          const nextIdx = idx + 1;
          if (nextIdx < activeList.length) {
            const nextItem = activeList[nextIdx];
            const isParagraphBreak =
              nextItem.pageNumber !== item.pageNumber ||
              nextItem.paragraphIndex !== item.paragraphIndex;
            const pauseMs = isParagraphBreak
              ? profile.pauseParagraphMs
              : profile.pauseSentenceMs;

            pauseTimerRef.current = window.setTimeout(() => {
              pauseTimerRef.current = null;
              if (utteranceTokenRef.current === myToken) {
                speakFromIndex(nextIdx, activeList);
              }
            }, pauseMs);
          } else if (autoFlipRef.current && canGoNextRef.current) {
            setIsSpeaking(false);
            pendingAutoPlayRef.current = true;
            setStatusLabel('Turning to next page…');
            autoFlipWaitTimerRef.current = window.setTimeout(() => {
              autoFlipWaitTimerRef.current = null;
              if (pendingAutoPlayRef.current) {
                onAutoFlipNextRef.current();
              }
            }, 340);
          } else {
            pendingAutoPlayRef.current = false;
            setIsSpeaking(false);
            setStatusLabel('Finished page');
          }
        };

        utterance.onerror = (ev) => {
          if (utteranceTokenRef.current !== myToken) return;
          if (ev.error === 'canceled' || ev.error === 'interrupted') return;
          setIsSpeaking(false);
          setErrorMsg(
            languageRef.current === 'hi'
              ? 'Could not play Hindi voice on this browser. Try Edge/Chrome or switch voice.'
              : 'Speech synthesis could not play this sentence.'
          );
        };

        try {
          synth.speak(utterance);
        } catch {
          setIsSpeaking(false);
          setErrorMsg('Audio playback could not start on this device.');
        }
      };

      microDelayTimerRef.current = window.setTimeout(() => {
        microDelayTimerRef.current = null;
        speakClause(0);
      }, 45);
    },
    []
  );

  // Unified jump-to-sentence (works seamlessly for both Studio WAV seek & Neural speech)
  const jumpToSentence = useCallback(
    (idx: number) => {
      const list = sentencesRef.current;
      if (!list.length) return;
      const safeIdx = Math.max(0, Math.min(list.length - 1, idx));

      if (activeEngineRef.current === 'studio' && studioTracksRef.current.length > 0) {
        const trackIdx = studioTracksRef.current.findIndex(
          (t) => safeIdx >= t.startSentenceIdx && safeIdx <= t.endSentenceIdx
        );
        if (trackIdx >= 0) {
          const track = studioTracksRef.current[trackIdx];
          const span = Math.max(1, track.endSentenceIdx - track.startSentenceIdx + 1);
          const ratio = (safeIdx - track.startSentenceIdx) / span;
          setCurrentIdx(safeIdx);
          playStudioTrack(trackIdx, ratio);
          return;
        }
      }
      speakFromIndex(safeIdx);
    },
    [playStudioTrack, speakFromIndex]
  );

  // Helper: Load zero-cost translated text + neural playback script for current spread
  const prepareTextScriptOnly = useCallback(
    async (
      targetLang: AudioBookLanguage,
      signal: AbortSignal
    ): Promise<{
      allSentences: AudiobookSentenceItem[];
      usedAnyCache: boolean;
      fetchedFresh: boolean;
      extractedByPage: Map<number, string[]>;
    }> => {
      if (!pdfDoc && !externalTextProvider) {
        return { allSentences: [], usedAnyCache: false, fetchedFresh: false, extractedByPage: new Map() };
      }

      const allSentences: AudiobookSentenceItem[] = [];
      const extractedByPage = new Map<number, string[]>();
      let usedAnyCache = false;
      let fetchedFresh = false;

      for (const pageNum of freeVisiblePageNumbers) {
        if (signal.aborted) break;

        if (targetLang === 'hi' && !externalSpreadToken) {
          const cached = readCachedHindiPage(bookId, pageNum);
          if (cached && cached.paragraphs.length > 0) {
            usedAnyCache = true;
            extractedByPage.set(
              pageNum,
              cached.paragraphs.map((p) => p.join(' ').trim()).filter(Boolean)
            );
            allSentences.push(...buildSentenceItemsFromParagraphs(pageNum, cached.paragraphs));
            continue;
          }
        }

        const extracted = await extractSourceForPage(pageNum);
        if (signal.aborted) break;
        if (extracted.paragraphs.length === 0) continue;

        extractedByPage.set(pageNum, extracted.paragraphs);

        if (targetLang === 'en') {
          allSentences.push(...extracted.sentences);
          continue;
        }

        setStatusLabel(`Translating page ${pageNum} to Hindi…`);
        let hindiParagraphs: string[][] = [];

        try {
          const resp = await fetch('/api/audiobook/translate-hindi', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              paragraphs: extracted.paragraphs,
              bookTitle,
              pageNumber: pageNum,
            }),
            signal,
          });
          const data = (await resp.json().catch(() => ({}))) as {
            ok?: boolean;
            paragraphs?: string[][];
            sentences?: string[];
            geminiConfigured?: boolean;
          };
          if (signal.aborted) break;
          if (typeof data.geminiConfigured === 'boolean') {
            setStudioConfigured(data.geminiConfigured);
            studioConfiguredRef.current = data.geminiConfigured;
          }
          if (resp.ok && data.ok) {
            hindiParagraphs =
              Array.isArray(data.paragraphs) && data.paragraphs.length > 0
                ? data.paragraphs
                : Array.isArray(data.sentences) && data.sentences.length > 0
                  ? [data.sentences]
                  : [];
          }
        } catch (serverErr) {
          if (signal.aborted) break;
          console.warn('Server Hindi translator unavailable, using direct free fallback:', serverErr);
        }

        if (hindiParagraphs.length === 0) {
          const clientChunks: string[][] = [];
          for (const para of extracted.paragraphs) {
            if (signal.aborted) break;
            const safePara = para.replace(/\s+/g, ' ').trim();
            if (!safePara) continue;

            const subChunks: string[] = [];
            if (safePara.length <= 1100) {
              subChunks.push(safePara);
            } else {
              const sents = safePara.split(/(?<=[.?!])\s+/).filter(Boolean);
              let buf = '';
              for (const s of sents) {
                if (!buf) buf = s;
                else if (buf.length + s.length + 1 <= 1100) buf = `${buf} ${s}`;
                else {
                  subChunks.push(buf);
                  buf = s;
                }
              }
              if (buf) subChunks.push(buf);
            }

            const translatedPieces: string[] = [];
            for (const chunk of subChunks) {
              if (signal.aborted) break;
              const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=hi&dt=t&q=${encodeURIComponent(
                chunk
              )}`;
              const gResp = await fetch(url, { signal });
              if (!gResp.ok) {
                throw new Error(
                  'Could not translate this page to Hindi right now. Please switch to English.'
                );
              }
              const gJson = (await gResp.json()) as unknown[];
              const segs = Array.isArray(gJson?.[0]) ? (gJson[0] as unknown[]) : [];
              const txt = segs
                .map((seg) => (Array.isArray(seg) && typeof seg[0] === 'string' ? seg[0] : ''))
                .join('')
                .replace(/\s+/g, ' ')
                .trim();
              if (txt) translatedPieces.push(txt);
            }
            const mergedPara = translatedPieces.join(' ').trim();
            if (mergedPara) clientChunks.push([mergedPara]);
          }
          hindiParagraphs = clientChunks;
        }

        if (hindiParagraphs.length === 0) {
          throw new Error('Unable to translate this page to Hindi right now. Please switch to English.');
        }

        if (!externalSpreadToken) {
          saveCachedHindiPage(bookId, pageNum, hindiParagraphs);
        }
        fetchedFresh = true;
        allSentences.push(...buildSentenceItemsFromParagraphs(pageNum, hindiParagraphs));
      }

      return { allSentences, usedAnyCache, fetchedFresh, extractedByPage };
    },
    [pdfDoc, externalTextProvider, externalSpreadToken, extractSourceForPage, freeVisiblePageNumbers, bookId, bookTitle]
  );

  // Main spread loader: Studio-Grade Gemini Audio first (with IndexedDB cache), auto-fallback to zero-cost Neural voice
  const loadSpread = useCallback(
    async (
      targetLang: AudioBookLanguage,
      targetStyle: AudiobookNarratorStyle,
      autoStart: boolean,
      preferStudioSynthesis: boolean
    ) => {
      fetchAbortRef.current?.abort();
      clearStudioObjectUrls();

      if ((!pdfDoc && !externalTextProvider) || isSpreadFullyProtected || freeVisiblePageNumbers.length === 0) {
        setSentences([]);
        setCurrentIdx(0);
        setIsPreparing(false);
        setStatusLabel('');
        return;
      }

      const controller = new AbortController();
      fetchAbortRef.current = controller;
      setIsPreparing(true);
      setErrorMsg(null);
      setStudioFromCache(false);

      try {
        // Check IndexedDB cache FIRST for all free visible pages (instant zero-API replay!)
        const cachedTracks: StudioPageTrack[] = [];
        const cachedSentences: AudiobookSentenceItem[] = [];
        let allPagesHitStudioCache = !externalSpreadToken;

        if (allPagesHitStudioCache) {
          for (const pageNum of freeVisiblePageNumbers) {
            const hit = await readCachedStudioAudio(bookId, pageNum, targetLang, targetStyle);
            if (controller.signal.aborted) return;
            if (!hit) {
              allPagesHitStudioCache = false;
              break;
            }
            const scriptParas =
              hit.scriptParagraphs && hit.scriptParagraphs.length > 0
                ? hit.scriptParagraphs
                : null;
            const pageSentences = scriptParas
              ? buildSentenceItemsFromParagraphs(pageNum, scriptParas)
              : (await extractSourceForPage(pageNum)).sentences;
            const startSentenceIdx = cachedSentences.length;
            cachedSentences.push(...pageSentences);
            const endSentenceIdx = Math.max(startSentenceIdx, cachedSentences.length - 1);
            const objUrl = URL.createObjectURL(hit.blob);
            studioUrlsToRevokeRef.current.push(objUrl);
            cachedTracks.push({
              pageNumber: pageNum,
              url: objUrl,
              voice: hit.voice || 'Studio',
              cached: true,
              startSentenceIdx,
              endSentenceIdx,
            });
          }
        }

        if (allPagesHitStudioCache && cachedTracks.length > 0) {
          studioTracksRef.current = cachedTracks;
          setSentences(cachedSentences);
          sentencesRef.current = cachedSentences;
          setCurrentIdx(0);
          setActiveEngine('studio');
          activeEngineRef.current = 'studio';
          setStudioVoiceLabel(cachedTracks[0].voice);
          setStudioFromCache(true);
          setIsPreparing(false);
          setStatusLabel(`Studio AI · Cached`);
          if (autoStart) {
            pendingAutoPlayRef.current = false;
            playStudioTrack(0, 0);
          }
          return;
        }

        // Clear partial cache URLs if we didn't hit all pages
        clearStudioObjectUrls();

        // Try Gemini Studio TTS when configured AND requested (autoStart or user asked for Studio playback)
        const shouldAttemptStudio =
          preferStudioSynthesis && studioConfiguredRef.current !== false;

        if (shouldAttemptStudio) {
          setStatusLabel(
            targetLang === 'hi'
              ? 'Generating Studio Hindi voice…'
              : 'Generating Studio English voice…'
          );

          const builtTracks: StudioPageTrack[] = [];
          const builtSentences: AudiobookSentenceItem[] = [];
          let studioFailed = false;
          let anyFreshFromServer = false;

          for (const pageNum of freeVisiblePageNumbers) {
            if (controller.signal.aborted) return;

            // Check single-page IndexedDB cache first (PDF pages only; EPUB spreads vary dynamically by font size)
            if (!externalSpreadToken) {
              const hit = await readCachedStudioAudio(bookId, pageNum, targetLang, targetStyle);
              if (controller.signal.aborted) return;
              if (hit && hit.scriptParagraphs && hit.scriptParagraphs.length > 0) {
                const pSents = buildSentenceItemsFromParagraphs(pageNum, hit.scriptParagraphs);
                const startSentenceIdx = builtSentences.length;
                builtSentences.push(...pSents);
                const endSentenceIdx = Math.max(startSentenceIdx, builtSentences.length - 1);
                const objUrl = URL.createObjectURL(hit.blob);
                studioUrlsToRevokeRef.current.push(objUrl);
                builtTracks.push({
                  pageNumber: pageNum,
                  url: objUrl,
                  voice: hit.voice || 'Studio',
                  cached: true,
                  startSentenceIdx,
                  endSentenceIdx,
                });
                continue;
              }
            }

            // Extract text (reuse cached Hindi text if we already translated this page)
            const cachedHi =
              targetLang === 'hi' && !externalSpreadToken
                ? readCachedHindiPage(bookId, pageNum)
                : null;
            let reqParagraphs: string[] = [];
            let scriptAlreadyTranslated = false;

            if (targetLang === 'hi' && cachedHi && cachedHi.paragraphs.length > 0) {
              reqParagraphs = cachedHi.paragraphs
                .map((sents) => sents.join(' ').trim())
                .filter(Boolean);
              scriptAlreadyTranslated = true;
            } else {
              const extracted = await extractSourceForPage(pageNum);
              if (controller.signal.aborted) return;
              reqParagraphs = extracted.paragraphs;
            }

            if (reqParagraphs.length === 0) continue;

            try {
              const resp = await fetch('/api/audiobook/synthesize-studio', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  paragraphs: reqParagraphs,
                  language: targetLang,
                  style: targetStyle,
                  scriptAlreadyTranslated,
                  bookTitle,
                  pageNumber: pageNum,
                }),
                signal: controller.signal,
              });

              const data = (await resp.json().catch(() => ({}))) as {
                ok?: boolean;
                configured?: boolean;
                cached?: boolean;
                fallbackToBrowser?: boolean;
                voice?: string;
                mimeType?: string;
                audioBase64?: string;
                scriptParagraphs?: string[][];
              };

              if (controller.signal.aborted) return;

              if (data.configured === false) {
                setStudioConfigured(false);
                studioConfiguredRef.current = false;
                studioFailed = true;
                break;
              }

              if (!resp.ok || !data.ok || !data.audioBase64) {
                studioFailed = true;
                break;
              }

              setStudioConfigured(true);
              studioConfiguredRef.current = true;

              const mimeType = data.mimeType || 'audio/wav';
              const wavBlob = base64ToAudioBlob(data.audioBase64, mimeType);
              const scriptParas =
                Array.isArray(data.scriptParagraphs) && data.scriptParagraphs.length > 0
                  ? data.scriptParagraphs
                  : reqParagraphs.map((p) => [p]);

              if (targetLang === 'hi' && !externalSpreadToken) {
                saveCachedHindiPage(bookId, pageNum, scriptParas);
              }
              if (!externalSpreadToken) {
                await saveCachedStudioAudio({
                  bookId,
                  pageNumber: pageNum,
                  language: targetLang,
                  style: targetStyle,
                  speedAtSave: speedRef.current,
                  voice: data.voice || 'Studio',
                  mimeType,
                  blob: wavBlob,
                  scriptParagraphs: scriptParas,
                });
              }
              anyFreshFromServer = !data.cached;

              const pSents = buildSentenceItemsFromParagraphs(pageNum, scriptParas);
              const startSentenceIdx = builtSentences.length;
              builtSentences.push(...pSents);
              const endSentenceIdx = Math.max(startSentenceIdx, builtSentences.length - 1);
              const objUrl = URL.createObjectURL(wavBlob);
              studioUrlsToRevokeRef.current.push(objUrl);
              builtTracks.push({
                pageNumber: pageNum,
                url: objUrl,
                voice: data.voice || 'Studio',
                cached: Boolean(data.cached),
                startSentenceIdx,
                endSentenceIdx,
              });
            } catch (studioErr) {
              if (controller.signal.aborted) return;
              console.warn('Studio synthesis failed, using neural fallback:', studioErr);
              studioFailed = true;
              break;
            }
          }

          if (!studioFailed && builtTracks.length > 0) {
            studioTracksRef.current = builtTracks;
            setSentences(builtSentences);
            sentencesRef.current = builtSentences;
            setCurrentIdx(0);
            setActiveEngine('studio');
            activeEngineRef.current = 'studio';
            setStudioVoiceLabel(builtTracks[0].voice);
            setStudioFromCache(!anyFreshFromServer);
            setIsPreparing(false);
            setStatusLabel(
              anyFreshFromServer ? `Studio AI · ${builtTracks[0].voice}` : 'Studio AI · Cached'
            );
            if (autoStart) {
              pendingAutoPlayRef.current = false;
              playStudioTrack(0, 0);
            }
            return;
          }

          // Clear partial URLs before falling back seamlessly to neural voice
          clearStudioObjectUrls();
        }

        // Zero-cost Neural Voice fallback (also used for instant script preview before user hits Play)
        setStatusLabel(
          targetLang === 'hi' ? 'Preparing Hindi script…' : 'Reading page text…'
        );
        const { allSentences, usedAnyCache, fetchedFresh } = await prepareTextScriptOnly(
          targetLang,
          controller.signal
        );
        if (controller.signal.aborted) return;

        setSentences(allSentences);
        sentencesRef.current = allSentences;
        setCurrentIdx(0);
        setActiveEngine('neural');
        activeEngineRef.current = 'neural';
        setIsPreparing(false);

        if (allSentences.length === 0) {
          setStatusLabel('No readable text on this page');
          if (autoStart && autoFlipRef.current && canGoNextRef.current) {
            pendingAutoPlayRef.current = true;
            setStatusLabel('Image page — turning next…');
            autoFlipWaitTimerRef.current = window.setTimeout(() => {
              autoFlipWaitTimerRef.current = null;
              if (pendingAutoPlayRef.current) {
                onAutoFlipNextRef.current();
              }
            }, 900);
          } else {
            pendingAutoPlayRef.current = false;
          }
          return;
        }

        setStatusLabel(
          targetLang === 'hi'
            ? usedAnyCache && !fetchedFresh
              ? 'Neural Hindi (cached)'
              : 'Neural Hindi ready'
            : 'Neural English ready'
        );

        if (autoStart) {
          pendingAutoPlayRef.current = false;
          speakFromIndex(0, allSentences);
        }
      } catch (err) {
        if (controller.signal.aborted) return;
        pendingAutoPlayRef.current = false;
        setIsPreparing(false);
        setIsSpeaking(false);
        setStatusLabel('');
        setErrorMsg(
          err instanceof Error
            ? err.message
            : 'Could not prepare audio narration for this page.'
        );
      }
    },
    [
      pdfDoc,
      externalTextProvider,
      externalSpreadToken,
      extractSourceForPage,
      isSpreadFullyProtected,
      freeVisiblePageNumbers,
      bookId,
      bookTitle,
      clearStudioObjectUrls,
      playStudioTrack,
      prepareTextScriptOnly,
      speakFromIndex,
    ]
  );

  // React to spread / language / style changes while the Audio Book mini-player is open
  useEffect(() => {
    if (!open) return;
    if (lastSpreadKeyRef.current === spreadKey) return;
    const wasSpeakingOrQueued = pendingAutoPlayRef.current || isSpeakingRef.current;
    lastSpreadKeyRef.current = spreadKey;
    stopSpeechEngine();

    if (isSpreadFullyProtected) {
      pendingAutoPlayRef.current = false;
      fetchAbortRef.current?.abort();
      clearStudioObjectUrls();
      setSentences([]);
      setCurrentIdx(0);
      setIsPreparing(false);
      setErrorMsg(null);
      setStatusLabel('Locked page');
      return;
    }

    if (wasSpeakingOrQueued && !isVideoPlaying) {
      void loadSpread(languageRef.current, narratorStyleRef.current, true, true);
    } else {
      pendingAutoPlayRef.current = false;
      // Load cached studio clip if available, otherwise fast script preview (save API quota until Play!)
      void loadSpread(languageRef.current, narratorStyleRef.current, false, false);
    }
  }, [open, spreadKey, isSpreadFullyProtected, isVideoPlaying, stopSpeechEngine, clearStudioObjectUrls, loadSpread]);

  // Pause narration cleanly if a video hotspot starts playing (avoid colliding audio)
  useEffect(() => {
    if (isVideoPlaying && (isSpeakingRef.current || pendingAutoPlayRef.current)) {
      pendingAutoPlayRef.current = false;
      stopSpeechEngine();
      setStatusLabel('Paused for video');
    }
  }, [isVideoPlaying, stopSpeechEngine]);

  // Cleanup when closing or unmounting
  useEffect(() => {
    if (!open) {
      pendingAutoPlayRef.current = false;
      fetchAbortRef.current?.abort();
      lastSpreadKeyRef.current = '';
      stopSpeechEngine();
      clearStudioObjectUrls();
    }
  }, [open, stopSpeechEngine, clearStudioObjectUrls]);

  useEffect(() => {
    return () => {
      pendingAutoPlayRef.current = false;
      fetchAbortRef.current?.abort();
      stopSpeechEngine();
      clearStudioObjectUrls();
    };
  }, [stopSpeechEngine, clearStudioObjectUrls]);

  // Auto-scroll highlighted active sentence in live subtitle drawer
  useEffect(() => {
    if (!scriptOpen) return;
    activeSentenceElRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [currentIdx, scriptOpen]);

  const handleTogglePlayPause = () => {
    if (isSpreadFullyProtected || isPreparing) return;

    if (isSpeaking) {
      pendingAutoPlayRef.current = false;
      stopSpeechEngine();
      setStatusLabel('Paused');
      return;
    }

    // If we already have Studio WAV tracks loaded for this spread, resume/play immediately
    if (studioTracksRef.current.length > 0 && activeEngine === 'studio') {
      const trackIdx = studioTrackIdxRef.current;
      const audio = audioElRef.current;
      if (audio && audio.currentTime > 0 && audio.currentTime < (audio.duration || Infinity) - 0.15) {
        audio.playbackRate = speedRef.current;
        const p = audio.play();
        setIsSpeaking(true);
        setStatusLabel(studioFromCache ? 'Studio AI · Cached' : `Studio AI · ${studioVoiceLabel}`);
        if (p && typeof p.catch === 'function') p.catch(() => setIsSpeaking(false));
      } else {
        playStudioTrack(Math.min(trackIdx, studioTracksRef.current.length - 1), 0);
      }
      return;
    }

    // If Studio TTS is configured on the server and not yet synthesized for this page, synthesize it now!
    if (studioConfigured === true) {
      void loadSpread(language, narratorStyle, true, true);
      return;
    }

    // Otherwise play immediately via zero-cost Neural Voice engine
    if (sentences.length > 0) {
      speakFromIndex(currentIdx < sentences.length ? currentIdx : 0);
    } else {
      void loadSpread(language, narratorStyle, true, false);
    }
  };

  const handleSwitchLanguage = (nextLang: AudioBookLanguage) => {
    if (nextLang === language) return;
    const resumeAfter = isSpeaking;
    stopSpeechEngine();
    pendingAutoPlayRef.current = false;
    setLanguage(nextLang);
    languageRef.current = nextLang;
    void loadSpread(nextLang, narratorStyle, resumeAfter, resumeAfter && studioConfigured === true);
  };

  const handleSwitchStyle = (nextStyle: AudiobookNarratorStyle) => {
    if (nextStyle === narratorStyle) return;
    const resumeAfter = isSpeaking;
    stopSpeechEngine();
    pendingAutoPlayRef.current = false;
    setNarratorStyle(nextStyle);
    narratorStyleRef.current = nextStyle;
    void loadSpread(language, nextStyle, resumeAfter, resumeAfter && studioConfigured === true);
  };

  const handleSelectSpeed = (nextSpeed: AudioBookSpeed) => {
    setSpeed(nextSpeed);
    speedRef.current = nextSpeed;
    if (activeEngine === 'studio' && audioElRef.current) {
      audioElRef.current.playbackRate = nextSpeed;
      return;
    }
    if (isSpeaking && sentences.length > 0) {
      speakFromIndex(currentIdx);
    }
  };

  const handleSelectVoice = (voiceUri: string) => {
    setPreferredVoiceUris((prev) => ({ ...prev, [language]: voiceUri }));
    writeSavedVoiceUri(language, voiceUri);
    const chosen = availableVoicesForLang.find((v) => v.voiceURI === voiceUri) || null;
    if (chosen) selectedVoiceRef.current = chosen;
    if (activeEngine === 'neural' && isSpeaking && sentences.length > 0) {
      speakFromIndex(currentIdx);
    }
  };

  const paragraphStartIndices = useMemo(() => {
    const starts: number[] = [];
    let lastKey = '';
    sentences.forEach((s, i) => {
      const k = `${s.pageNumber}:${s.paragraphIndex}`;
      if (k !== lastKey) {
        starts.push(i);
        lastKey = k;
      }
    });
    return starts;
  }, [sentences]);

  const currentParagraphPos = useMemo(() => {
    let pos = 0;
    for (let i = 0; i < paragraphStartIndices.length; i += 1) {
      if (paragraphStartIndices[i] <= currentIdx) pos = i;
      else break;
    }
    return pos;
  }, [paragraphStartIndices, currentIdx]);

  const handlePrevParagraph = () => {
    if (!sentences.length) return;
    const curStart = paragraphStartIndices[currentParagraphPos] ?? 0;
    const targetIdx =
      currentIdx > curStart
        ? curStart
        : paragraphStartIndices[Math.max(0, currentParagraphPos - 1)] ?? 0;
    if (isSpeaking) jumpToSentence(targetIdx);
    else setCurrentIdx(targetIdx);
  };

  const handleNextParagraph = () => {
    if (!sentences.length) return;
    const nextPos = currentParagraphPos + 1;
    if (nextPos < paragraphStartIndices.length) {
      const targetIdx = paragraphStartIndices[nextPos];
      if (isSpeaking) jumpToSentence(targetIdx);
      else setCurrentIdx(targetIdx);
    } else if (canGoNext && autoFlip) {
      pendingAutoPlayRef.current = isSpeaking;
      onAutoFlipNext();
    }
  };

  const handleClosePlayer = () => {
    pendingAutoPlayRef.current = false;
    fetchAbortRef.current?.abort();
    stopSpeechEngine();
    clearStudioObjectUrls();
    onClose();
  };

  if (!open || isVideoPlaying) return null;

  const activeSentence = sentences[currentIdx];
  const progressPct =
    activeEngine === 'studio' && studioProgressPct > 0
      ? studioProgressPct
      : sentences.length > 0
        ? Math.min(100, Math.round(((currentIdx + 1) / sentences.length) * 100))
        : 0;

  const pageBadge =
    freeVisiblePageNumbers.length === 1
      ? `Page ${freeVisiblePageNumbers[0]}`
      : freeVisiblePageNumbers.length > 1
        ? `Pages ${freeVisiblePageNumbers[0]}–${freeVisiblePageNumbers[freeVisiblePageNumbers.length - 1]}`
        : visiblePageNumbers.length > 0
          ? `Page ${visiblePageNumbers[0]}`
          : '';

  const showFallbackTipBadge =
    studioConfigured === false && !isSpreadFullyProtected && !isNeuralEdgeVoice(selectedVoice);

  return (
    <div
      role="region"
      aria-label="AI Audio Book Narrator"
      className="fixed bottom-[64px] left-1/2 -translate-x-1/2 sm:left-auto sm:translate-x-0 sm:right-5 w-[calc(100vw-20px)] max-w-[448px] z-[148] flex flex-col gap-2 pointer-events-auto"
    >
      {/* Hidden audio element powering Studio-Grade Gemini WAV playback */}
      <audio ref={audioElRef} preload="auto" className="hidden" />

      {/* Collapsible Live Subtitle / Translated Script Drawer */}
      {scriptOpen && (
        <div className="rounded-2xl bg-[#181a21]/92 backdrop-blur-xl border border-white/15 shadow-[0_18px_48px_rgba(0,0,0,0.55)] overflow-hidden text-[#f5f2eb]">
          <div className="px-3.5 py-2 border-b border-white/10 flex items-center justify-between gap-2 bg-white/[0.03]">
            <div className="flex items-center gap-2 min-w-0">
              <Captions className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span className="text-[11px] font-semibold tracking-wide truncate">
                {language === 'hi' ? 'Live Hindi Script' : 'Live English Script'}
              </span>
              {pageBadge && (
                <span className="text-[10px] font-mono text-white/50 shrink-0">{pageBadge}</span>
              )}
            </div>
            <button
              type="button"
              onClick={() => setScriptOpen(false)}
              aria-label="Hide live script"
              className="w-6 h-6 rounded-full hover:bg-white/10 flex items-center justify-center text-white/70 hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="max-h-[210px] overflow-y-auto p-3 flex flex-col gap-1.5">
            {isSpreadFullyProtected ? (
              <div className="py-5 flex flex-col items-center justify-center text-center gap-2 text-white/65">
                <Lock className="w-5 h-5 text-amber-300/85" />
                <p className="text-xs">Narration and script are locked on paid/preview pages.</p>
              </div>
            ) : isPreparing ? (
              <div className="py-6 flex items-center justify-center gap-2 text-xs text-amber-200/90">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>{statusLabel || 'Preparing script…'}</span>
              </div>
            ) : sentences.length === 0 ? (
              <p className="py-5 text-center text-xs text-white/55">
                {errorMsg ? 'Translation unavailable right now.' : 'No selectable text detected on this page.'}
              </p>
            ) : (
              sentences.map((s, idx) => {
                const isActive = idx === currentIdx;
                return (
                  <button
                    key={s.id}
                    ref={isActive ? activeSentenceElRef : null}
                    type="button"
                    onClick={() => jumpToSentence(idx)}
                    className={`w-full text-left px-2.5 py-1.5 rounded-lg text-[13px] leading-relaxed transition-all cursor-pointer border-l-2 ${
                      isActive
                        ? 'bg-amber-500/20 border-amber-400 text-amber-50 font-medium shadow-[inset_0_0_0_1px_rgba(251,191,36,0.22)]'
                        : 'border-transparent text-white/72 hover:text-white hover:bg-white/[0.06]'
                    }`}
                  >
                    {s.text}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* Main Glass Floating Mini-Player */}
      <div className="rounded-2xl bg-[#181a21]/92 backdrop-blur-xl border border-white/15 shadow-[0_18px_50px_rgba(0,0,0,0.6)] text-[#f5f2eb] overflow-hidden">
        {/* Top Accent Progress Strip */}
        <div className="w-full h-[3px] bg-white/10 overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-amber-500 to-orange-400 transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        <div className="py-3 px-3 sm:px-4 flex flex-col gap-2.5 overflow-hidden">
          {/* Header Row: Brand/Status + Studio/Neural Badge + Script + Close */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <div
                className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 border ${
                  isSpeaking
                    ? 'bg-amber-500/20 border-amber-400/45 text-amber-300'
                    : 'bg-white/[0.07] border-white/15 text-amber-200/85'
                }`}
              >
                {isPreparing ? (
                  <Loader2 className="w-4 h-4 animate-spin text-amber-300" />
                ) : isSpeaking ? (
                  <Volume2 className="w-4 h-4 animate-pulse" />
                ) : (
                  <Headphones className="w-4 h-4" />
                )}
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-semibold leading-tight text-white flex items-center gap-1.5 truncate">
                  <span>Audio Book</span>
                  {activeEngine === 'studio' ? (
                    <span className="inline-flex items-center gap-0.5 px-1.5 py-[1px] rounded bg-amber-500/20 border border-amber-400/35 text-[9px] font-semibold text-amber-200 shrink-0">
                      <Sparkles className="w-2.5 h-2.5" />
                      Studio{studioFromCache ? ' · Cached' : ''}
                    </span>
                  ) : studioConfigured === true ? (
                    <span className="inline-flex items-center gap-0.5 px-1.5 py-[1px] rounded bg-amber-500/15 border border-amber-400/25 text-[9px] font-medium text-amber-200/90 shrink-0">
                      Studio AI Ready
                    </span>
                  ) : null}
                  {pageBadge && (
                    <span className="font-mono text-[10px] font-normal text-white/50 shrink-0">
                      · {pageBadge}
                    </span>
                  )}
                </p>
                <p className="text-[10px] text-white/60 leading-tight truncate mt-0.5">
                  {isSpreadFullyProtected
                    ? 'Locked page — upgrade to listen'
                    : isPreparing
                      ? statusLabel || 'Preparing…'
                      : activeEngine === 'studio'
                        ? `${narratorStyle === 'storyteller' ? 'कहानीकार' : 'शांत गाइड'} · ${studioVoiceLabel || 'Studio Voice'}`
                        : selectedVoice
                          ? `${statusLabel ? `${statusLabel} · ` : ''}${formatVoiceShortName(selectedVoice)}`
                          : statusLabel || (language === 'hi' ? 'Hindi Ready' : 'English Ready')}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => setScriptOpen((v) => !v)}
                aria-pressed={scriptOpen}
                title={scriptOpen ? 'Hide live subtitles' : 'Show live translated script'}
                className={`h-7 px-2 rounded-lg text-[10px] font-medium inline-flex items-center gap-1 border transition-colors cursor-pointer ${
                  scriptOpen
                    ? 'bg-amber-500/22 border-amber-400/45 text-amber-200'
                    : 'bg-white/[0.06] border-white/10 text-white/75 hover:bg-white/12 hover:text-white'
                }`}
              >
                <Captions className="w-3.5 h-3.5" />
                <span className="hidden xs:inline">Script</span>
              </button>
              <button
                type="button"
                onClick={handleClosePlayer}
                aria-label="Close Audio Book player"
                title="Close Audio Book"
                className="w-7 h-7 rounded-lg hover:bg-white/12 flex items-center justify-center text-white/70 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Language Segmented Toggle: हिंदी (Hindi AI) vs English (Original) */}
          <div className="grid grid-cols-2 gap-1 p-0.5 rounded-xl bg-black/30 border border-white/10">
            <button
              type="button"
              onClick={() => handleSwitchLanguage('hi')}
              aria-pressed={language === 'hi'}
              className={`h-7 rounded-lg text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                language === 'hi'
                  ? 'bg-gradient-to-r from-amber-500 to-orange-500 text-[#1c1917] shadow-sm'
                  : 'text-white/70 hover:text-white hover:bg-white/[0.06]'
              }`}
            >
              <Sparkles className="w-3 h-3 shrink-0" />
              <span className="truncate">हिंदी (Hindi AI)</span>
            </button>
            <button
              type="button"
              onClick={() => handleSwitchLanguage('en')}
              aria-pressed={language === 'en'}
              className={`h-7 rounded-lg text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                language === 'en'
                  ? 'bg-[#f5f2eb] text-[#1c1917] shadow-sm'
                  : 'text-white/70 hover:text-white hover:bg-white/[0.06]'
              }`}
            >
              <BookOpen className="w-3 h-3 shrink-0" />
              <span className="truncate">English (Original)</span>
            </button>
          </div>

          {/* Narrator Style Selector: Storyteller / कहानीकार vs Calm Guide / शांत गाइड */}
          <div className="flex items-center gap-1.5">
            <span className="text-[10px] font-medium text-white/50 shrink-0 pl-0.5">Style</span>
            <div className="grid grid-cols-2 gap-1 flex-1 p-0.5 rounded-lg bg-white/[0.04] border border-white/[0.09]">
              <button
                type="button"
                onClick={() => handleSwitchStyle('storyteller')}
                aria-pressed={narratorStyle === 'storyteller'}
                className={`h-6 rounded-md text-[10px] font-medium inline-flex items-center justify-center gap-1 transition-all cursor-pointer ${
                  narratorStyle === 'storyteller'
                    ? 'bg-amber-500/22 border border-amber-400/40 text-amber-100'
                    : 'text-white/60 hover:text-white hover:bg-white/[0.06]'
                }`}
              >
                <Feather className="w-3 h-3 shrink-0" />
                <span className="truncate">Storyteller / कहानीकार</span>
              </button>
              <button
                type="button"
                onClick={() => handleSwitchStyle('calm')}
                aria-pressed={narratorStyle === 'calm'}
                className={`h-6 rounded-md text-[10px] font-medium inline-flex items-center justify-center gap-1 transition-all cursor-pointer ${
                  narratorStyle === 'calm'
                    ? 'bg-sky-500/20 border border-sky-400/35 text-sky-100'
                    : 'text-white/60 hover:text-white hover:bg-white/[0.06]'
                }`}
              >
                <Wind className="w-3 h-3 shrink-0" />
                <span className="truncate">Calm Guide / शांत गाइड</span>
              </button>
            </div>
          </div>

          {/* Natural Narrator Voice Selector Dropdown (shown when using Neural browser engine) */}
          {activeEngine === 'neural' && speechSupported && availableVoicesForLang.length > 0 && (
            <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-white/[0.04] border border-white/[0.09]">
              <Volume2 className="w-3.5 h-3.5 text-amber-300/85 shrink-0" />
              <label
                htmlFor="oms-audiobook-voice-select"
                className="text-[10px] font-medium text-white/55 shrink-0"
              >
                Voice
              </label>
              <select
                id="oms-audiobook-voice-select"
                value={selectedVoice?.voiceURI || ''}
                onChange={(e) => handleSelectVoice(e.target.value)}
                aria-label="Select narrator voice"
                className="flex-1 min-w-0 bg-transparent text-[11px] font-medium text-amber-100 focus:outline-none cursor-pointer truncate"
              >
                {availableVoicesForLang.map((v) => (
                  <option
                    key={v.voiceURI}
                    value={v.voiceURI}
                    className="bg-[#181a21] text-[#f5f2eb]"
                  >
                    {formatVoiceOptionLabel(v)}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Subtle Tip Badge when Studio API key is not configured yet */}
          {(showFallbackTipBadge || (studioConfigured === false && !isSpreadFullyProtected)) && (
            <div className="px-2.5 py-1 rounded-lg bg-amber-500/[0.08] border border-amber-400/20 flex items-center gap-1.5 text-[10px] text-amber-200/85">
              <Sparkles className="w-3 h-3 text-amber-300 shrink-0" />
              <span className="truncate">
                Tip: Open in Edge or add Gemini Key for Studio Voice
              </span>
            </div>
          )}

          {/* Locked Notice / Errors / Missing Hindi Voice Hints */}
          {isSpreadFullyProtected ? (
            <div className="rounded-xl bg-amber-500/12 border border-amber-400/30 px-3 py-2.5 flex items-start gap-2 text-[11px] text-amber-100">
              <Lock className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
              <span>
                Audio narration is blocked on pages restricted by preview or paid access rules. Flip to a free page to continue listening.
              </span>
            </div>
          ) : !speechSupported && studioConfigured !== true ? (
            <div className="rounded-xl bg-rose-500/15 border border-rose-400/30 px-3 py-2 flex items-start gap-2 text-[11px] text-rose-100">
              <AlertCircle className="w-4 h-4 text-rose-300 shrink-0 mt-0.5" />
              <span>Your browser does not support built-in voice narration. Please use Chrome, Edge, or Safari.</span>
            </div>
          ) : errorMsg ? (
            <div className="rounded-xl bg-rose-500/15 border border-rose-400/30 px-3 py-2 flex items-start justify-between gap-2 text-[11px] text-rose-100">
              <div className="flex items-start gap-1.5 min-w-0">
                <AlertCircle className="w-3.5 h-3.5 text-rose-300 shrink-0 mt-0.5" />
                <span className="leading-snug">{errorMsg}</span>
              </div>
              {language === 'hi' && (
                <button
                  type="button"
                  onClick={() => handleSwitchLanguage('en')}
                  className="shrink-0 px-2 py-0.5 rounded bg-white/15 hover:bg-white/25 text-white font-medium cursor-pointer"
                >
                  Use English
                </button>
              )}
            </div>
          ) : (
            <>
              {hasPartialLock && (
                <p className="text-[10px] text-amber-200/80 px-1 flex items-center gap-1">
                  <Lock className="w-3 h-3 shrink-0" />
                  <span>Narrating free page only (locked page skipped).</span>
                </p>
              )}
              {missingHindiVoice && studioConfigured !== true && (
                <p className="text-[10px] text-amber-200/80 px-1">
                  No native hi-IN voice detected — Microsoft Edge offers Swara/Madhur Natural voices.
                </p>
              )}
            </>
          )}

          {/* Compact Current Sentence Preview (when script drawer is closed) */}
          {!scriptOpen && !isSpreadFullyProtected && !errorMsg && (activeSentence || isPreparing) && (
            <button
              type="button"
              onClick={() => setScriptOpen(true)}
              className="w-full text-left px-2.5 py-1.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.09] border border-white/[0.08] flex items-center justify-between gap-2 cursor-pointer transition-colors"
              title="Tap to expand live script"
            >
              <span className="text-[11px] text-amber-100/92 truncate">
                {isPreparing ? statusLabel || 'Preparing Hindi narration…' : activeSentence?.text}
              </span>
              <ChevronRight className="w-3.5 h-3.5 text-white/45 shrink-0" />
            </button>
          )}

          {/* Main Transport Controls + Animated Equalizer + Speed + Auto-Flip Toggle
              Mobile (<640px): Row 1 = Transport + Visualizer (left) & Auto-Flip (right); Row 2 = Full-width 4-col Speed Bar
              Desktop (sm+): Single row = Transport -> Speed -> Auto-Flip */}
          <div className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-y-2.5 gap-x-2 pt-0.5">
            {/* Prev Paragraph / Play-Pause / Equalizer Bars / Next Paragraph */}
            <div className="order-1 flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                disabled={isSpreadFullyProtected || isPreparing || sentences.length === 0}
                onClick={handlePrevParagraph}
                aria-label="Previous paragraph"
                title="Previous paragraph"
                className="w-7 h-7 rounded-full bg-white/[0.08] hover:bg-white/16 disabled:opacity-35 flex items-center justify-center text-white cursor-pointer disabled:cursor-not-allowed transition-colors"
              >
                <SkipBack className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                disabled={isSpreadFullyProtected || isPreparing || (!speechSupported && studioConfigured !== true)}
                onClick={handleTogglePlayPause}
                aria-label={isSpeaking ? 'Pause narration' : 'Play narration'}
                title={isSpeaking ? 'Pause' : 'Play'}
                className="w-10 h-10 rounded-full bg-gradient-to-br from-amber-400 to-orange-500 hover:from-amber-300 hover:to-orange-400 disabled:opacity-45 text-[#1c1917] flex items-center justify-center shadow-[0_6px_20px_rgba(245,158,11,0.35)] cursor-pointer disabled:cursor-not-allowed transition-all"
              >
                {isPreparing ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : isSpeaking ? (
                  <Pause className="w-4 h-4 fill-[#1c1917]" />
                ) : (
                  <Play className="w-4 h-4 fill-[#1c1917] ml-0.5" />
                )}
              </button>

              {/* Living Waveform / Equalizer Bars next to Play Button */}
              <div
                aria-hidden="true"
                className="h-5 w-5 flex items-end justify-center gap-[2px] px-0.5"
                title={isSpeaking ? 'Playing audio' : 'Idle'}
              >
                {(['oms-eq-bar-1', 'oms-eq-bar-2', 'oms-eq-bar-3', 'oms-eq-bar-4'] as const).map(
                  (cls, i) => (
                    <span
                      key={cls}
                      className={`w-[3px] rounded-full transition-all duration-200 ${
                        isSpeaking
                          ? `h-full bg-gradient-to-t from-amber-500 to-amber-200 oms-eq-bar ${cls}`
                          : i % 2 === 0
                            ? 'h-[30%] bg-white/30'
                            : 'h-[48%] bg-white/25'
                      }`}
                    />
                  )
                )}
              </div>

              <button
                type="button"
                disabled={isSpreadFullyProtected || isPreparing || sentences.length === 0}
                onClick={handleNextParagraph}
                aria-label="Next paragraph"
                title="Next paragraph"
                className="w-7 h-7 rounded-full bg-white/[0.08] hover:bg-white/16 disabled:opacity-35 flex items-center justify-center text-white cursor-pointer disabled:cursor-not-allowed transition-colors"
              >
                <SkipForward className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Auto-Flip Next Page Toggle (Row 1 right on mobile, far right on desktop) */}
            <button
              type="button"
              role="switch"
              aria-checked={autoFlip}
              onClick={() => setAutoFlip((v) => !v)}
              title="Automatically turn to the next page when narration finishes"
              className={`order-2 sm:order-3 h-7 px-2.5 rounded-lg text-[10px] font-medium inline-flex items-center gap-1.5 border cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                autoFlip
                  ? 'bg-emerald-500/18 border-emerald-400/40 text-emerald-200'
                  : 'bg-white/[0.05] border-white/10 text-white/55 hover:text-white'
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                  autoFlip ? 'bg-emerald-400' : 'bg-white/35'
                }`}
              />
              <span>Auto-Flip</span>
            </button>

            {/* Speed Selector Pills (Row 2 full-width 4-col bar on mobile, middle cluster on desktop) */}
            <div className="order-3 sm:order-2 grid grid-cols-4 gap-1 w-full sm:w-auto sm:flex sm:items-center sm:gap-0.5 p-0.5 rounded-lg bg-black/30 border border-white/10 sm:shrink-0">
              {SPEED_OPTIONS.map((sp) => (
                <button
                  key={sp}
                  type="button"
                  onClick={() => handleSelectSpeed(sp)}
                  aria-pressed={speed === sp}
                  className={`px-1.5 h-7 sm:h-6 rounded-md font-mono text-[10px] font-medium cursor-pointer transition-colors whitespace-nowrap text-center ${
                    speed === sp
                      ? 'bg-white/20 text-amber-200'
                      : 'text-white/55 hover:text-white'
                  }`}
                >
                  {sp}x
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
