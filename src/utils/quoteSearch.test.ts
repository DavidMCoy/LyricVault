import { describe, it, expect } from 'vitest';
import { Song } from '../types/lyrics';
import { searchLyricSnippets, pickRandomStanza } from './quoteSearch';

function makeSong(overrides: Partial<Song>): Song {
  return {
    id: overrides.id || 'song-1',
    trackName: overrides.trackName || 'Test Track',
    artistName: overrides.artistName || 'Test Artist',
    instrumental: false,
    source: 'custom',
    addedAt: 1000,
    updatedAt: 1000,
    isFavorite: overrides.isFavorite ?? false,
    plainLyrics: overrides.plainLyrics || '',
    syncedLyrics: overrides.syncedLyrics || '',
  };
}

const SAMPLE_SONGS: Song[] = [
  makeSong({
    id: 's1',
    trackName: 'Hotel California',
    artistName: 'Eagles',
    isFavorite: true,
    plainLyrics: [
      '[Verse 1]',
      'On a dark desert highway',
      'Cool wind in my hair',
      'Warm smell of colitas',
      '',
      '[Chorus]',
      'Welcome to the Hotel California',
      'Such a lovely place',
    ].join('\n'),
  }),
  makeSong({
    id: 's2',
    trackName: 'Let It Be',
    artistName: 'The Beatles',
    isFavorite: false,
    plainLyrics: [
      '[Verse 1]',
      'When I find myself in times of trouble',
      'Mother Mary comes to me',
      'Speaking words of wisdom',
      'Let it be',
    ].join('\n'),
  }),
  makeSong({
    id: 's3',
    trackName: 'Rise Up',
    artistName: 'Andra Day',
    isFavorite: true,
    plainLyrics: [
      '[Chorus]',
      'And I will rise up',
      'I will rise like the day',
      'I will rise unafraid',
      'And stand strong through the storm',
    ].join('\n'),
  }),
];

describe('quoteSearch', () => {
  it('returns 3-line context snippets with exact lineIndex and matchedTerms for phrase search', () => {
    const matches = searchLyricSnippets(SAMPLE_SONGS, { query: 'desert highway' });
    expect(matches.length).toBe(1);
    expect(matches[0].song.id).toBe('s1');
    expect(matches[0].lineIndex).toBe(1);
    expect(matches[0].matchedTerms).toContain('desert highway');
    // Line 0 is [Verse 1] section header, skipped; line 1 (match) and line 2 (context) included
    expect(matches[0].snippetLines.map((l) => l.text)).toEqual([
      'On a dark desert highway',
      'Cool wind in my hair',
    ]);
    expect(matches[0].snippetLines[0].isMatchLine).toBe(true);
    expect(matches[0].snippetLines[1].isMatchLine).toBe(false);
  });

  it('matches situational mood topics like road-trip and resilience offline', () => {
    const roadMatches = searchLyricSnippets(SAMPLE_SONGS, { moodId: 'road-trip' });
    expect(roadMatches.some((m) => m.song.id === 's1')).toBe(true);

    const resilienceMatches = searchLyricSnippets(SAMPLE_SONGS, { moodId: 'resilience' });
    expect(resilienceMatches.some((m) => m.song.id === 's3')).toBe(true);
    expect(resilienceMatches[0].matchedTerms.length).toBeGreaterThan(0);
  });

  it('respects artistFingerprint and favoritesOnly filters', () => {
    const beatlesOnly = searchLyricSnippets(SAMPLE_SONGS, {
      query: 'wisdom',
      artistFingerprint: 'beatles',
    });
    expect(beatlesOnly.length).toBe(1);
    expect(beatlesOnly[0].song.id).toBe('s2');

    const favOnlyWisdom = searchLyricSnippets(SAMPLE_SONGS, {
      query: 'wisdom',
      favoritesOnly: true,
    });
    expect(favOnlyWisdom.length).toBe(0);

    const favOnlyStorm = searchLyricSnippets(SAMPLE_SONGS, {
      moodId: 'resilience',
      favoritesOnly: true,
    });
    expect(favOnlyStorm.length).toBeGreaterThan(0);
    expect(favOnlyStorm.every((m) => m.song.isFavorite)).toBe(true);
  });

  it('pickRandomStanza skips section headers and returns a 2-4 line stanza', () => {
    const stanza = pickRandomStanza(SAMPLE_SONGS, { favoritesOnly: true });
    expect(stanza).not.toBeNull();
    expect(stanza!.snippetLines.length).toBeGreaterThanOrEqual(2);
    expect(stanza!.snippetLines.length).toBeLessThanOrEqual(4);
    for (const line of stanza!.snippetLines) {
      expect(line.text.startsWith('[')).toBe(false);
    }
  });
});
