import { describe, it, expect } from 'vitest';
import starterClassics from './starterClassics.json';
import { validateAndSanitizeBackup } from '../utils/exportImport';

const BANNED_SUBSTRING_TITLES = [
  'Jailhouse Rock',
  'Hotel California',
  'Billie Jean',
  'Bohemian Rhapsody',
  'This Land Is Your Land',
  'Over the Rainbow',
  'Rudolph the Red-Nosed Reindeer',
  'White Christmas',
  'Dream a Little Dream',
  'You Are My Sunshine',
  "I'll Fly Away",
];

const BANNED_EXACT_TITLES = new Set(['summertime']);

describe('starterClassics copyright-safe dataset', () => {
  it('validates against the backup sanitizer and includes at least 100 songs', () => {
    const validated = validateAndSanitizeBackup(starterClassics);
    expect(validated.songs.length).toBeGreaterThanOrEqual(100);
    expect(validated.playlists.length).toBeGreaterThanOrEqual(3);
  });

  it('has unique IDs, valid playlist song references, and clean multi-line lyrics', () => {
    const ids = new Set<string>();
    for (const song of starterClassics.songs) {
      expect(ids.has(song.id)).toBe(false);
      ids.add(song.id);

      const nonEmptyLines = song.plainLyrics
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean);
      expect(nonEmptyLines.length).toBeGreaterThanOrEqual(4);
      expect(song.plainLyrics).not.toMatch(/^Lyrics for .+ by /i);
      expect(song.plainLyrics).not.toMatch(/\[\d{2}:\d{2}\.\d{2,3}\]/);
      expect(song.plainLyrics).not.toMatch(/<[^>]+>/);
    }

    for (const pl of starterClassics.playlists) {
      expect(pl.songIds.length).toBeGreaterThan(0);
      for (const sid of pl.songIds) {
        expect(ids.has(sid)).toBe(true);
      }
    }
  });

  it('tags every song as Public Domain or CC BY 4.0 with proper attribution and zero copyrighted hits', () => {
    for (const song of starterClassics.songs) {
      const tags = song.tags || [];
      const isPd = tags.includes('Public Domain');
      const isCc = tags.includes('CC BY 4.0');
      expect(isPd || isCc).toBe(true);

      if (isCc) {
        expect(song.notes).toMatch(/Josh Woodward/i);
        expect(song.notes).toMatch(/joshwoodward\.com/i);
      }

      const lowerTitle = song.trackName.trim().toLowerCase();
      expect(BANNED_EXACT_TITLES.has(lowerTitle)).toBe(false);
      for (const banned of BANNED_SUBSTRING_TITLES) {
        expect(lowerTitle).not.toContain(banned.toLowerCase());
      }
    }
  });
});
