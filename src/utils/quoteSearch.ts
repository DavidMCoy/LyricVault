import { Song } from '../types/lyrics';
import { parseLRC } from './lrcParser';
import { getArtistFingerprint } from './artistNormalizer';

export const SECTION_MARKER_REGEX =
  /^\s*(\[[^\]]+\]|\((?:Verse|Chorus|Bridge|Intro|Outro|Solo|Pre-Chorus|Interlude|Hook|Refrain|Instrumental|Coda|Tag)[^)]*\)|(?:Verse|Chorus|Bridge|Intro|Outro|Pre-Chorus|Solo|Interlude|Refrain|Hook)(?:\s+\d+)?\s*:?)\s*$/i;

export interface MoodTopic {
  id: string;
  label: string;
  keywords: string[];
}

export const MOOD_TOPICS: MoodTopic[] = [
  {
    id: 'road-trip',
    label: 'Road Trip',
    keywords: ['highway', 'road', 'wheels', 'drive', 'driving', 'miles', 'dust', 'horizon', 'car', 'ride', 'run', 'free', 'coast', 'wind'],
  },
  {
    id: 'heartbreak',
    label: 'Heartbreak',
    keywords: ['heart', 'broken', 'tears', 'goodbye', 'cry', 'crying', 'alone', 'miss', 'pain', 'hurt', 'leave', 'left', 'ache', 'lonely'],
  },
  {
    id: 'resilience',
    label: 'Resilience',
    keywords: ['strong', 'rise', 'fight', 'stand', 'survive', 'storm', 'fire', 'unbroken', 'hold on', 'keep going', 'brave', 'climb', 'overcome'],
  },
  {
    id: 'nostalgia',
    label: 'Nostalgia',
    keywords: ['remember', 'yesterday', 'memory', 'memories', 'years', 'young', 'time', 'back then', 'old', 'photograph', 'summer', 'home'],
  },
  {
    id: 'freedom',
    label: 'Freedom',
    keywords: ['free', 'freedom', 'fly', 'wings', 'sky', 'wild', 'open', 'break', 'escape', 'chains', 'bird', 'wind', 'runaway'],
  },
  {
    id: 'night-rain',
    label: 'Night & Rain',
    keywords: ['night', 'midnight', 'moon', 'stars', 'rain', 'shadow', 'dark', 'thunder', 'storm', 'street', 'lights', 'silence'],
  },
  {
    id: 'love',
    label: 'Love',
    keywords: ['love', 'kiss', 'darling', 'baby', 'forever', 'hold', 'arms', 'sweet', 'heart', 'soul', 'together', 'yours', 'mine'],
  },
  {
    id: 'hope',
    label: 'Hope',
    keywords: ['hope', 'light', 'sun', 'morning', 'dawn', 'shine', 'tomorrow', 'dream', 'believe', 'bright', 'new day', 'faith', 'rainbow'],
  },
  {
    id: 'rebellion',
    label: 'Rebellion',
    keywords: ['rebel', 'wild', 'loud', 'rock', 'break', 'rules', 'riot', 'shout', 'scream', 'fire', 'thunder', 'electric', 'trouble'],
  },
  {
    id: 'good-times',
    label: 'Good Times',
    keywords: ['dance', 'smile', 'laugh', 'party', 'joy', 'happy', 'celebrate', 'sing', 'tonight', 'alive', 'cheers', 'sunshine', 'groove'],
  },
];

export interface SnippetLine {
  lineIndex: number;
  text: string;
  isMatchLine: boolean;
}

export interface QuoteMatch {
  id: string;
  song: Song;
  lineIndex: number;
  snippetLines: SnippetLine[];
  matchedTerms: string[];
}

export interface QuoteSearchOptions {
  query?: string;
  moodId?: string;
  artistFingerprint?: string;
  favoritesOnly?: boolean;
  maxPerSong?: number;
}

/**
 * Extracts normalized plain-text lines for a song (matching LyricsDisplay line indices).
 */
export function getCleanLyricLines(song: Song): string[] {
  let raw = '';
  if (song.plainLyrics && song.plainLyrics.trim().length > 0) {
    raw = song.plainLyrics.trim();
  } else if (song.syncedLyrics && song.syncedLyrics.trim().length > 0) {
    const parsed = parseLRC(song.syncedLyrics);
    raw = (parsed.plainText || song.syncedLyrics).trim();
  }
  if (!raw) return [];
  return raw.split(/\r?\n/);
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function buildSnippetWindow(lines: string[], matchIndex: number): SnippetLine[] {
  const result: SnippetLine[] = [];
  const start = Math.max(0, matchIndex - 1);
  const end = Math.min(lines.length - 1, matchIndex + 1);
  for (let i = start; i <= end; i++) {
    const trimmed = lines[i].trim();
    if (!trimmed) continue;
    if (i !== matchIndex && SECTION_MARKER_REGEX.test(trimmed)) continue;
    result.push({
      lineIndex: i,
      text: trimmed,
      isMatchLine: i === matchIndex,
    });
  }
  return result;
}

function filterCandidateSongs(
  songs: Song[],
  artistFingerprint?: string,
  favoritesOnly?: boolean
): Song[] {
  return songs.filter((song) => {
    if (favoritesOnly && !song.isFavorite) return false;
    if (artistFingerprint && getArtistFingerprint(song.artistName) !== artistFingerprint) {
      return false;
    }
    return true;
  });
}

/**
 * Searches all offline songs for keyword/phrase matches or situational mood themes,
 * returning 3-line context snippets with exact line indices for Notebook jump-to-line.
 */
export function searchLyricSnippets(
  songs: Song[],
  options: QuoteSearchOptions
): QuoteMatch[] {
  const {
    query = '',
    moodId,
    artistFingerprint,
    favoritesOnly = false,
    maxPerSong = 2,
  } = options;

  const trimmedQuery = query.trim();
  const mood = moodId ? MOOD_TOPICS.find((m) => m.id === moodId) : undefined;
  if (!trimmedQuery && !mood) return [];

  const candidates = filterCandidateSongs(songs, artistFingerprint, favoritesOnly);
  const queryLower = trimmedQuery.toLowerCase();
  const queryTokens = queryLower
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2);

  const moodPatterns = mood
    ? mood.keywords.map((kw) => ({
        kw,
        regex: new RegExp(`\\b${escapeRegExp(kw)}\\b`, 'i'),
      }))
    : [];

  const scoredMatches: { match: QuoteMatch; score: number }[] = [];

  for (const song of candidates) {
    const lines = getCleanLyricLines(song);
    if (lines.length === 0) continue;

    const lineHits: { lineIndex: number; score: number; terms: string[] }[] = [];

    for (let i = 0; i < lines.length; i++) {
      const trimmed = lines[i].trim();
      if (!trimmed || SECTION_MARKER_REGEX.test(trimmed)) continue;

      const lower = trimmed.toLowerCase();
      let score = 0;
      const terms: string[] = [];

      if (trimmedQuery) {
        if (lower.includes(queryLower)) {
          score += 10;
          terms.push(trimmedQuery);
        } else if (
          queryTokens.length > 1 &&
          queryTokens.every((tok) => lower.includes(tok))
        ) {
          score += 6;
          terms.push(...queryTokens);
        } else {
          continue;
        }
      }

      if (moodPatterns.length > 0) {
        let moodHits = 0;
        for (const { kw, regex } of moodPatterns) {
          if (regex.test(trimmed)) {
            moodHits++;
            if (!terms.includes(kw)) {
              terms.push(kw);
            }
          }
        }
        if (!trimmedQuery && moodHits === 0) continue;
        score += moodHits * 4;
      }

      if (score > 0 && terms.length > 0) {
        lineHits.push({ lineIndex: i, score, terms });
      }
    }

    // Rank highest-scoring lines in the song and pick up to maxPerSong non-overlapping windows
    lineHits.sort((a, b) => b.score - a.score || a.lineIndex - b.lineIndex);
    const chosenIndices: number[] = [];

    for (const hit of lineHits) {
      if (chosenIndices.length >= maxPerSong) break;
      const overlaps = chosenIndices.some((idx) => Math.abs(idx - hit.lineIndex) <= 2);
      if (overlaps) continue;

      chosenIndices.push(hit.lineIndex);
      scoredMatches.push({
        score: hit.score,
        match: {
          id: `${song.id}:${hit.lineIndex}`,
          song,
          lineIndex: hit.lineIndex,
          snippetLines: buildSnippetWindow(lines, hit.lineIndex),
          matchedTerms: hit.terms,
        },
      });
    }
  }

  scoredMatches.sort((a, b) => b.score - a.score);
  return scoredMatches.map((item) => item.match);
}

/**
 * Picks a random 2-4 line stanza from the offline library for "Inspire Me".
 */
export function pickRandomStanza(
  songs: Song[],
  options: { artistFingerprint?: string; favoritesOnly?: boolean; excludeSongId?: string } = {}
): QuoteMatch | null {
  const { artistFingerprint, favoritesOnly = false, excludeSongId } = options;
  const filtered = filterCandidateSongs(songs, artistFingerprint, favoritesOnly);

  interface StanzaCandidate {
    song: Song;
    startLineIndex: number;
    lines: SnippetLine[];
  }

  const buildStanzasForSong = (song: Song): StanzaCandidate[] => {
    const rawLines = getCleanLyricLines(song);
    const stanzas: StanzaCandidate[] = [];
    let buffer: { lineIndex: number; text: string }[] = [];

    const flushBuffer = () => {
      if (buffer.length === 0) return;
      // Chunk long blocks into 2-4 line stanzas
      for (let i = 0; i < buffer.length; i += 4) {
        let slice = buffer.slice(i, i + 4);
        if (slice.length === 1 && stanzas.length > 0) {
          continue;
        }
        if (slice.length >= 2) {
          stanzas.push({
            song,
            startLineIndex: slice[0].lineIndex,
            lines: slice.map((entry, idx) => ({
              lineIndex: entry.lineIndex,
              text: entry.text,
              isMatchLine: idx === 0,
            })),
          });
        }
      }
      buffer = [];
    };

    for (let i = 0; i < rawLines.length; i++) {
      const trimmed = rawLines[i].trim();
      if (!trimmed || SECTION_MARKER_REGEX.test(trimmed)) {
        flushBuffer();
      } else {
        buffer.push({ lineIndex: i, text: trimmed });
      }
    }
    flushBuffer();

    return stanzas;
  };

  let songsWithStanzas = filtered
    .map((song) => ({ song, stanzas: buildStanzasForSong(song) }))
    .filter((entry) => entry.stanzas.length > 0);

  if (songsWithStanzas.length === 0) return null;

  if (excludeSongId && songsWithStanzas.length > 1) {
    songsWithStanzas = songsWithStanzas.filter((entry) => entry.song.id !== excludeSongId);
  }

  const chosenSong = songsWithStanzas[Math.floor(Math.random() * songsWithStanzas.length)];
  const chosenStanza =
    chosenSong.stanzas[Math.floor(Math.random() * chosenSong.stanzas.length)];

  return {
    id: `random:${chosenSong.song.id}:${chosenStanza.startLineIndex}`,
    song: chosenSong.song,
    lineIndex: chosenStanza.startLineIndex,
    snippetLines: chosenStanza.lines,
    matchedTerms: [],
  };
}
