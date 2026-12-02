import { describe, it, expect } from 'vitest';
import { validateAndSanitizeBackup } from './exportImport';

describe('validateAndSanitizeBackup', () => {
  it('accepts valid backup data, normalizes metadata, and strips unexpected fields', () => {
    const raw = JSON.parse(
      JSON.stringify({
        version: 1,
        exportedAt: 1700000000000,
        songs: [
          {
            id: 's1',
            trackName: '  Back In Black  ',
            artistName: 'AC DC',
            plainLyrics: 'Back in black',
            isFavorite: true,
            scrollSpeed: 0.75,
            extraMaliciousProp: '<script>alert(1)</script>',
          },
        ],
        playlists: [
          {
            id: 'pl1',
            name: 'Gig Set',
            songIds: ['s1', 's1'],
            color: '#9A5B2F',
          },
        ],
      })
    );

    const validated = validateAndSanitizeBackup(raw);
    expect(validated.songs).toHaveLength(1);
    expect(validated.songs[0].trackName).toBe('Back In Black');
    expect(validated.songs[0].artistName).toBe('AC/DC');
    expect(validated.songs[0].scrollSpeed).toBe(0.75);
    expect((validated.songs[0] as any).extraMaliciousProp).toBeUndefined();

    expect(validated.playlists).toHaveLength(1);
    expect(validated.playlists[0].songIds).toEqual(['s1']);
    expect(validated.playlists[0].color).toBe('#9A5B2F');
  });

  it('rejects non-object roots, missing songs array, and unsupported version', () => {
    expect(() => validateAndSanitizeBackup(null)).toThrow(/root must be a JSON object/i);
    expect(() => validateAndSanitizeBackup([])).toThrow(/root must be a JSON object/i);
    expect(() => validateAndSanitizeBackup({ version: 0, songs: [] })).toThrow(/version/i);
    expect(() => validateAndSanitizeBackup({ songs: 'not-an-array' })).toThrow(/missing "songs" array/i);
  });

  it('rejects songs missing required string fields and playlists with invalid songIds', () => {
    expect(() =>
      validateAndSanitizeBackup({
        songs: [{ id: 's1', trackName: '', artistName: 'Eagles' }],
      })
    ).toThrow(/trackName/i);

    expect(() =>
      validateAndSanitizeBackup({
        songs: [{ id: 's1', trackName: 'Hotel California', artistName: 'Eagles' }],
        playlists: [{ id: 'pl1', name: 'Set', songIds: [123] }],
      })
    ).toThrow(/songIds/i);
  });

  it('drops invalid optional fields cleanly without crashing', () => {
    const validated = validateAndSanitizeBackup({
      songs: [
        {
          id: 's2',
          trackName: 'Yesterday',
          artistName: 'The Beatles',
          duration: -50,
          scrollSpeed: 999,
          source: 'unknown-provider',
          tags: ['classic', 42, '   '],
        },
      ],
      playlists: [
        {
          id: 'pl2',
          name: 'Acoustic',
          songIds: ['s2'],
          color: 'javascript:alert(1)',
        },
      ],
    });

    expect(validated.songs[0].duration).toBe(0);
    expect(validated.songs[0].scrollSpeed).toBeUndefined();
    expect(validated.songs[0].source).toBe('custom');
    expect(validated.songs[0].tags).toEqual(['classic']);
    expect(validated.playlists[0].color).toBeUndefined();
  });
});
