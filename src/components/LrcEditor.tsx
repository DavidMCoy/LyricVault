import React, { useState } from 'react';
import { Save, ArrowLeft, Tag, Wand2 } from 'lucide-react';
import { Song } from '../types/lyrics';
import { parseLRC } from '../utils/lrcParser';
import {
  canonicalizeArtistDisplayName,
  computeArtistSortName,
  computeTrackSortName,
} from '../utils/artistNormalizer';
import { saveSong } from '../services/db';

interface LrcEditorProps {
  initialSong?: Song | null;
  onSaveSuccess: (song: Song) => void;
  onCancel: () => void;
}

export const LrcEditor: React.FC<LrcEditorProps> = ({
  initialSong,
  onSaveSuccess,
  onCancel,
}) => {
  const getInitialPlainLyrics = () => {
    if (!initialSong) return '';
    if (initialSong.plainLyrics && initialSong.plainLyrics.trim().length > 0) {
      return initialSong.plainLyrics.trim();
    }
    if (initialSong.syncedLyrics && initialSong.syncedLyrics.trim().length > 0) {
      const parsed = parseLRC(initialSong.syncedLyrics);
      return parsed.plainText || initialSong.syncedLyrics;
    }
    return '';
  };

  const [trackName, setTrackName] = useState(initialSong?.trackName || '');
  const [artistName, setArtistName] = useState(initialSong?.artistName || '');
  const [artistSortName, setArtistSortName] = useState(
    initialSong?.artistSortName ||
      (initialSong?.artistName ? computeArtistSortName(initialSong.artistName) : '')
  );
  const [trackSortName, setTrackSortName] = useState(
    initialSong?.trackSortName ||
      (initialSong?.trackName ? computeTrackSortName(initialSong.trackName) : '')
  );
  const [isArtistSortCustom, setIsArtistSortCustom] = useState(Boolean(initialSong?.artistSortName));
  const [isTrackSortCustom, setIsTrackSortCustom] = useState(Boolean(initialSong?.trackSortName));
  const [albumName, setAlbumName] = useState(initialSong?.albumName || '');
  const [notes, setNotes] = useState(initialSong?.notes || '');
  const [scrollSpeed, setScrollSpeed] = useState<number>(initialSong?.scrollSpeed || 1);
  const [plainLyricsText, setPlainLyricsText] = useState(getInitialPlainLyrics);

  const handleArtistChange = (val: string) => {
    setArtistName(val);
    if (!isArtistSortCustom) {
      setArtistSortName(computeArtistSortName(val));
    }
  };

  const handleTrackChange = (val: string) => {
    setTrackName(val);
    if (!isTrackSortCustom) {
      setTrackSortName(computeTrackSortName(val));
    }
  };

  const handleAutoNormalize = () => {
    const cleanArtist = canonicalizeArtistDisplayName(artistName);
    setArtistName(cleanArtist);
    setArtistSortName(computeArtistSortName(cleanArtist));
    setTrackSortName(computeTrackSortName(trackName));
    setIsArtistSortCustom(false);
    setIsTrackSortCustom(false);
  };

  const handleSave = async () => {
    if (!trackName.trim() || !artistName.trim()) {
      alert('Please provide both Song Title and Artist Name.');
      return;
    }

    const parsed = parseLRC(plainLyricsText);
    const cleanedPlain = parsed.hasSync && parsed.plainText ? parsed.plainText : plainLyricsText.trim();
    const canonicalArtist = canonicalizeArtistDisplayName(artistName);

    const songToSave: Song = {
      id: initialSong?.id || `custom-${Date.now()}`,
      trackName: trackName.trim(),
      artistName: canonicalArtist,
      artistSortName: (artistSortName || computeArtistSortName(canonicalArtist)).trim(),
      trackSortName: (trackSortName || computeTrackSortName(trackName)).trim(),
      albumName: albumName.trim(),
      syncedLyrics: '',
      plainLyrics: cleanedPlain,
      instrumental: false,
      source: 'custom',
      addedAt: initialSong?.addedAt || Date.now(),
      updatedAt: Date.now(),
      isFavorite: initialSong?.isFavorite || false,
      notes: notes.trim(),
      scrollSpeed,
    };

    const savedId = await saveSong(songToSave);
    onSaveSuccess({ ...songToSave, id: savedId });
  };

  return (
    <div className="p-4 pt-safe-status max-w-2xl mx-auto space-y-4 pb-36 animate-fade-in">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <button
            onClick={onCancel}
            className="p-1.5 rounded-xl text-ink-muted hover:text-ink bg-surface border border-paper-border"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <h2 className="font-serif text-sm font-bold text-ink">
            {initialSong ? 'Edit Lyric Sheet' : 'New Lyric Sheet'}
          </h2>
        </div>

        <button
          onClick={handleSave}
          className="px-3.5 py-1.5 rounded-xl bg-accent hover:bg-accent-hover text-accent-ink font-bold text-xs flex items-center gap-1.5 shadow-sm active:scale-95 transition-all"
        >
          <Save className="w-3.5 h-3.5" /> Save to Notebook
        </button>
      </div>

      {/* Primary Metadata Inputs */}
      <div className="bg-surface border border-paper-border p-3.5 rounded-2xl space-y-3 shadow-sm">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <div>
            <label className="text-[10px] text-ink-muted font-semibold uppercase">Song Title *</label>
            <input
              type="text"
              value={trackName}
              onChange={(e) => handleTrackChange(e.target.value)}
              placeholder="e.g. Come Together"
              className="w-full bg-elevated border border-paper-border rounded-xl px-2.5 py-1.5 text-xs text-ink placeholder-ink-subtle focus:outline-none focus:border-accent mt-1"
            />
          </div>
          <div>
            <label className="text-[10px] text-ink-muted font-semibold uppercase">Artist Name *</label>
            <input
              type="text"
              value={artistName}
              onChange={(e) => handleArtistChange(e.target.value)}
              placeholder="e.g. The Beatles or AC/DC"
              className="w-full bg-elevated border border-paper-border rounded-xl px-2.5 py-1.5 text-xs text-ink placeholder-ink-subtle focus:outline-none focus:border-accent mt-1"
            />
          </div>
          <div>
            <label className="text-[10px] text-ink-muted font-semibold uppercase">Album (Optional)</label>
            <input
              type="text"
              value={albumName}
              onChange={(e) => setAlbumName(e.target.value)}
              placeholder="e.g. Abbey Road"
              className="w-full bg-elevated border border-paper-border rounded-xl px-2.5 py-1.5 text-xs text-ink placeholder-ink-subtle focus:outline-none focus:border-accent mt-1"
            />
          </div>
        </div>

        {/* Dedicated Sort Metadata Tags Section */}
        <div className="pt-2.5 border-t border-paper-border space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold uppercase tracking-wider text-accent flex items-center gap-1.5">
              <Tag className="w-3 h-3" />
              Dedicated Sort Metadata Tags (Alphabetical Filing)
            </span>
            <button
              type="button"
              onClick={handleAutoNormalize}
              className="text-[10px] text-ink hover:text-accent flex items-center gap-1 px-2 py-0.5 rounded-lg bg-inset border border-paper-border transition-colors"
              title="Auto-generate sort tags and canonical band name"
            >
              <Wand2 className="w-3 h-3 text-accent" />
              Auto-Format Tags
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="text-[10px] text-ink-muted font-medium">
                Artist Sort Tag <span className="text-ink-subtle">(e.g. "Beatles, The" files under B)</span>
              </label>
              <input
                type="text"
                value={artistSortName}
                onChange={(e) => {
                  setIsArtistSortCustom(true);
                  setArtistSortName(e.target.value);
                }}
                placeholder="e.g. Beatles, The"
                className="w-full bg-elevated border border-paper-border rounded-xl px-2.5 py-1.5 text-xs text-accent font-medium focus:outline-none focus:border-accent mt-1"
              />
            </div>

            <div>
              <label className="text-[10px] text-ink-muted font-medium">
                Song Title Sort Tag <span className="text-ink-subtle">(ignores leading "The")</span>
              </label>
              <input
                type="text"
                value={trackSortName}
                onChange={(e) => {
                  setIsTrackSortCustom(true);
                  setTrackSortName(e.target.value);
                }}
                placeholder="e.g. Sound of Silence, The"
                className="w-full bg-elevated border border-paper-border rounded-xl px-2.5 py-1.5 text-xs text-accent font-medium focus:outline-none focus:border-accent mt-1"
              />
            </div>
          </div>

          {/* Performance Notes & Default Scroll Speed */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2">
            <div className="sm:col-span-2">
              <label className="text-[10px] text-ink-muted font-medium">
                Performance Notes <span className="text-ink-subtle">(Capo, Key, Tempo, Cues)</span>
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g. Capo 2 • Key of G • Slow intro"
                className="w-full bg-elevated border border-paper-border rounded-xl px-2.5 py-1.5 text-xs text-ink placeholder-ink-subtle focus:outline-none focus:border-accent mt-1"
              />
            </div>
            <div>
              <label className="text-[10px] text-ink-muted font-medium">
                Saved Auto-Scroll Speed
              </label>
              <div className="flex items-center gap-1 mt-1">
                {[
                  { value: 0.5, label: '.5x' },
                  { value: 0.75, label: '.75x' },
                  { value: 1, label: '1x' },
                  { value: 2, label: '2x' },
                ].map((spd) => (
                  <button
                    key={spd.value}
                    type="button"
                    onClick={() => setScrollSpeed(spd.value)}
                    className={`flex-1 py-1.5 rounded-lg text-xs font-bold border transition-colors ${
                      scrollSpeed === spd.value
                        ? 'bg-accent-soft border-accent-border text-accent'
                        : 'bg-elevated border-paper-border text-ink-muted hover:text-ink'
                    }`}
                  >
                    {spd.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Plain Lyrics Editor */}
      <div className="space-y-2">
        <label className="text-xs font-semibold text-ink block">
          Song Lyrics
        </label>
        <textarea
          value={plainLyricsText}
          onChange={(e) => setPlainLyricsText(e.target.value)}
          rows={18}
          placeholder="Type or paste the song lyrics here..."
          className="w-full bg-elevated border border-paper-border rounded-2xl p-4 font-serif text-sm text-ink placeholder-ink-subtle focus:outline-none focus:border-accent leading-relaxed shadow-inner notebook-ruled"
        />
      </div>
    </div>
  );
};
