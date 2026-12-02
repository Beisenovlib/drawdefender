import type { SpellDefinition } from '../types';

interface SpeechRecLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  onresult: ((ev: SpeechRecEventLike) => void) | null;
  onerror: ((ev: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

interface SpeechRecEventLike {
  results: ArrayLike<{
    isFinal: boolean;
    [index: number]: { transcript: string };
  }>;
}

function normalizeWords(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
}

function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
    }
  }
  return dp[m][n];
}

function wordsRoughlyMatch(spoken: string, target: string): boolean {
  if (spoken === target) return true;
  const maxDist = target.length <= 3 ? 1 : Math.floor(target.length * 0.34);
  return levenshtein(spoken, target) <= maxDist;
}

const LETTER_HOMOPHONES: Record<string, string[]> = {
  A: ['a', 'ay', 'eh', 'hey', 'ei'],
  B: ['b', 'be', 'bee'],
  C: ['c', 'see', 'sea', 'si'],
  D: ['d', 'dee', 'di'],
  E: ['e', 'ee'],
  F: ['f', 'ef', 'eff'],
  G: ['g', 'gee', 'ji'],
  H: ['h', 'aitch', 'ach', 'age'],
  I: ['i', 'eye', 'aye', 'ai'],
  J: ['j', 'jay', 'jey'],
  K: ['k', 'kay', 'okay', 'ok'],
  L: ['l', 'el', 'ell'],
  M: ['m', 'em'],
  N: ['n', 'en'],
  O: ['o', 'oh', 'owe', 'oo'],
  P: ['p', 'pea', 'pee', 'pi'],
  Q: ['q', 'cue', 'queue', 'kyu'],
  R: ['r', 'are', 'ar'],
  S: ['s', 'es', 'ess'],
  T: ['t', 'tea', 'tee', 'ti'],
  U: ['u', 'you', 'yu'],
  V: ['v', 'vee', 'we'],
  W: ['w', 'double', 'doubleu'],
  X: ['x', 'ex', 'eks'],
  Y: ['y', 'why', 'wai'],
  Z: ['z', 'zee', 'zed', 'zi']
};

/**
 * Matches spoken single English letters (including common STT homophones like "see" -> C, "oh" -> O).
 */
export function matchSpokenLetter(transcript: string, candidateLetters: string[]): string | null {
  const words = normalizeWords(transcript);
  if (words.length === 0) return null;

  const candidates = candidateLetters.map((l) => l.toUpperCase());
  // Prefer the most recently spoken word
  for (let wi = words.length - 1; wi >= 0; wi--) {
    const w = words[wi];
    for (const ch of candidates) {
      if (w === ch.toLowerCase()) return ch;
      const homos = LETTER_HOMOPHONES[ch];
      if (homos && homos.includes(w)) return ch;
    }
  }
  return null;
}

export interface SpellMatchResult {
  spell: SpellDefinition;
  score: number;
  matchedIndices: number[];
}

/**
 * Matches spoken transcript against a list of expected spells using fuzzy word overlap
 * so kids' accents and slight pronunciation differences still register fairly.
 */
export function matchSpokenSpell(
  transcript: string,
  spells: SpellDefinition[],
  threshold = 0.55
): SpellMatchResult | null {
  const spokenWords = normalizeWords(transcript);
  if (spokenWords.length === 0) return null;

  let best: SpellMatchResult | null = null;

  for (const spell of spells) {
    const targetWords = normalizeWords(spell.phrase);
    if (targetWords.length === 0) continue;

    const matchedIndices: number[] = [];
    targetWords.forEach((tw, idx) => {
      if (spokenWords.some((sw) => wordsRoughlyMatch(sw, tw))) {
        matchedIndices.push(idx);
      }
    });

    const score = matchedIndices.length / targetWords.length;
    if (score >= threshold && (!best || score > best.score)) {
      best = { spell, score, matchedIndices };
    }
  }

  return best;
}

export function getMatchedWordIndices(transcript: string, targetPhrase: string): number[] {
  const spokenWords = normalizeWords(transcript);
  const targetWords = normalizeWords(targetPhrase);
  const matched: number[] = [];
  targetWords.forEach((tw, idx) => {
    if (spokenWords.some((sw) => wordsRoughlyMatch(sw, tw))) {
      matched.push(idx);
    }
  });
  return matched;
}

export class VoiceSpellListener {
  private rec: SpeechRecLike | null = null;
  public isListening = false;

  public static isSupported(): boolean {
    if (typeof window === 'undefined') return false;
    const w = window as unknown as Record<string, unknown>;
    return Boolean(w.SpeechRecognition || w.webkitSpeechRecognition);
  }

  public start(
    onTranscript: (text: string, isFinal: boolean, alternatives: string[]) => void,
    onError: (reason: string) => void,
    onEnded: () => void
  ): boolean {
    if (typeof window === 'undefined') return false;
    const w = window as unknown as Record<string, new () => SpeechRecLike>;
    const Ctor = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!Ctor) {
      onError('Распознавание речи не поддерживается этим браузером.');
      return false;
    }

    try {
      this.stop();
      const rec = new Ctor();
      rec.lang = 'en-US';
      rec.interimResults = true;
      rec.continuous = true;
      rec.maxAlternatives = 3;

      rec.onresult = (ev) => {
        const lastIdx = ev.results.length - 1;
        if (lastIdx < 0) return;
        const latest = ev.results[lastIdx];
        const alts: string[] = [];
        // Collect all alternatives from the latest utterance plus full running transcript
        let full = '';
        for (let i = 0; i < ev.results.length; i++) {
          full += ev.results[i][0].transcript + ' ';
        }
        const altObj = latest as unknown as { length: number; [k: number]: { transcript: string } };
        const altCount = altObj.length ?? 1;
        for (let a = 0; a < altCount; a++) {
          if (altObj[a]?.transcript) alts.push(altObj[a].transcript.trim());
        }
        onTranscript(full.trim(), latest.isFinal, alts);
      };

      rec.onerror = (ev) => {
        this.isListening = false;
        onError(ev.error === 'not-allowed' ? 'Нет доступа к микрофону (или нужен HTTPS).' : `Микрофон: ${ev.error}`);
      };

      rec.onend = () => {
        this.isListening = false;
        onEnded();
      };

      this.rec = rec;
      this.isListening = true;
      rec.start();
      return true;
    } catch {
      this.isListening = false;
      onError('Не удалось включить микрофон.');
      return false;
    }
  }

  public stop(): void {
    if (this.rec) {
      try {
        this.rec.stop();
      } catch {
        // Ignore stop errors
      }
      this.rec = null;
    }
    this.isListening = false;
  }
}
