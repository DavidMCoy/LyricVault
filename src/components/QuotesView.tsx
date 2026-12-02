import React, { useState, useEffect, useMemo } from 'react';
import {
  Quote,
  Search,
  Sparkles,
  Star,
  Shuffle,
  BookOpen,
  X,
  Users,
} from 'lucide-react';
import { Song } from '../types/lyrics';
import { getLocalSongs } from '../services/db';
import {
  getArtistFingerprint,
  canonicalizeArtistDisplayName,
  computeArtistSortName,
} from '../utils/artistNormalizer';
import {
  MOOD_TOPICS,
  QuoteMatch,
  searchLyricSnippets,
  pickRandomStanza,
} from '../utils/quoteSearch';

interface QuotesViewProps {
  onOpenSongAtLine: (song: Song, lineIndex: number, terms: string[]) => void;
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function renderHighlightedLine(text: string, terms: string[]): React.ReactNode {
  const cleanTerms = terms.map((t) => t.trim()).filter((t) => t.length >= 2);
  if (cleanTerms.length === 0) return text;

  const pattern = new RegExp(`(${cleanTerms.map(escapeRegExp).join('|')})`, 'gi');
  const parts = text.split(pattern);

  return parts.map((part, idx) => {
    const isMatch = cleanTerms.some((t) => t.toLowerCase() === part.toLowerCase());
    if (isMatch) {
      return (
        <mark
          key={idx}
          className="bg-highlight text-ink px-0.5 rounded font-semibold"
        >
          {part}
        </mark>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

export const QuotesView: React.FC<QuotesViewProps> = ({ onOpenSongAtLine }) => {
  const [songs, setSongs] = useState<Song[]>([]);
  const [query, setQuery] = useState('');
  const [selectedMoodId, setSelectedMoodId] = useState<string>('');
  const [selectedArtistFp, setSelectedArtistFp] = useState<string>('');
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [randomSpark, setRandomSpark] = useState<QuoteMatch | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let active = true;
    getLocalSongs()
      .then((list) => {
        if (!active) return;
        setSongs(list);
        setRandomSpark(pickRandomStanza(list));
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  // Build sorted list of canonical artists from offline library
  const artistOptions = useMemo(() => {
    const map = new Map<string, { fp: string; displayName: string; sortName: string }>();
    for (const song of songs) {
      const fp = getArtistFingerprint(song.artistName);
      if (!map.has(fp)) {
        const displayName = canonicalizeArtistDisplayName(song.artistName);
        const sortName = computeArtistSortName(displayName, song.artistSortName);
        map.set(fp, { fp, displayName, sortName });
      }
    }
    return Array.from(map.values()).sort((a, b) =>
      a.sortName.localeCompare(b.sortName, undefined, { sensitivity: 'base' })
    );
  }, [songs]);

  const handleShuffleSpark = () => {
    const next = pickRandomStanza(songs, {
      artistFingerprint: selectedArtistFp || undefined,
      favoritesOnly,
      excludeSongId: randomSpark?.song.id,
    });
    setRandomSpark(next);
  };

  // Re-roll spark automatically if scope narrows out current spark
  useEffect(() => {
    if (songs.length === 0) return;
    if (
      !randomSpark ||
      (favoritesOnly && !randomSpark.song.isFavorite) ||
      (selectedArtistFp &&
        getArtistFingerprint(randomSpark.song.artistName) !== selectedArtistFp)
    ) {
      setRandomSpark(
        pickRandomStanza(songs, {
          artistFingerprint: selectedArtistFp || undefined,
          favoritesOnly,
        })
      );
    }
  }, [selectedArtistFp, favoritesOnly, songs]);

  const hasActiveSearch = Boolean(query.trim() || selectedMoodId);

  const snippetMatches = useMemo(() => {
    if (!hasActiveSearch) return [];
    return searchLyricSnippets(songs, {
      query,
      moodId: selectedMoodId || undefined,
      artistFingerprint: selectedArtistFp || undefined,
      favoritesOnly,
      maxPerSong: 2,
    });
  }, [songs, query, selectedMoodId, selectedArtistFp, favoritesOnly, hasActiveSearch]);

  const activeMoodLabel = MOOD_TOPICS.find((m) => m.id === selectedMoodId)?.label;

  return (
    <div className="p-3 sm:p-4 max-w-2xl mx-auto space-y-4 pb-36 animate-fade-in">
      {/* Intro Banner */}
      <div className="bg-surface border border-paper-border rounded-2xl p-3.5 shadow-sm">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="font-serif text-base font-bold text-ink flex items-center gap-2">
              <Quote className="w-4 h-4 text-accent" />
              Lyric Snippets & Inspiration
            </h2>
            <p className="text-xs text-ink-muted mt-0.5">
              Mine your {songs.length} offline lyric sheets for a remembered line, quote, or mood — works 100% offline.
            </p>
          </div>
        </div>
      </div>

      {/* Keyword / Phrase Search Input */}
      <div className="relative">
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search inside lyrics for a phrase, word, or line..."
          className="w-full bg-elevated border border-paper-border focus:border-accent rounded-2xl py-3 pl-10 pr-9 text-sm text-ink placeholder-ink-subtle focus:outline-none focus:ring-2 focus:ring-accent/20 shadow-sm"
        />
        <Search className="w-4 h-4 text-ink-subtle absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        {query && (
          <button
            type="button"
            onClick={() => setQuery('')}
            aria-label="Clear lyric search"
            className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-ink-subtle hover:text-ink"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Scope Filters: Artist Dropdown + Favorites Only Pill */}
      <div className="flex items-center gap-2 flex-wrap">
        <div className="relative flex-1 min-w-[170px]">
          <Users className="w-3.5 h-3.5 text-accent absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <select
            value={selectedArtistFp}
            onChange={(e) => setSelectedArtistFp(e.target.value)}
            aria-label="Filter snippets by artist"
            className="w-full bg-surface border border-paper-border focus:border-accent rounded-xl py-2 pl-8 pr-3 text-xs font-semibold text-ink focus:outline-none"
          >
            <option value="">All Artists ({artistOptions.length})</option>
            {artistOptions.map((artist) => (
              <option key={artist.fp} value={artist.fp}>
                {artist.displayName}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={() => setFavoritesOnly(!favoritesOnly)}
          className={`px-3 py-2 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition-all active:scale-95 ${
            favoritesOnly
              ? 'bg-accent text-accent-ink border-accent shadow-sm'
              : 'bg-surface border-paper-border text-ink-muted hover:text-ink'
          }`}
        >
          <Star className={`w-3.5 h-3.5 ${favoritesOnly ? 'fill-current' : ''}`} />
          <span>Favorites Only</span>
        </button>
      </div>

      {/* Situational & Mood Chips */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between px-0.5">
          <span className="text-[11px] font-bold uppercase tracking-wider text-ink-muted flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-accent" />
            Situations & Moods
          </span>
          {selectedMoodId && (
            <button
              type="button"
              onClick={() => setSelectedMoodId('')}
              className="text-[11px] font-semibold text-accent hover:underline"
            >
              Clear mood
            </button>
          )}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {MOOD_TOPICS.map((topic) => {
            const isSelected = selectedMoodId === topic.id;
            return (
              <button
                key={topic.id}
                type="button"
                onClick={() => setSelectedMoodId(isSelected ? '' : topic.id)}
                className={`px-3 py-1.5 rounded-xl border text-xs font-semibold transition-all active:scale-95 ${
                  isSelected
                    ? 'bg-accent text-accent-ink border-accent shadow-sm'
                    : 'bg-surface hover:bg-inset border-paper-border text-ink-muted hover:text-ink'
                }`}
              >
                {topic.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* "Inspire Me" Random Quote / Stanza Shuffle Card */}
      <div className="relative bg-elevated border border-paper-border border-l-4 border-l-accent rounded-r-2xl rounded-l-md p-4 shadow-sm overflow-hidden">
        <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-paper-border/70">
          <span className="text-[11px] font-bold uppercase tracking-wider text-accent flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5" />
            Inspire Me — Lyric Spark
          </span>
          <button
            type="button"
            onClick={handleShuffleSpark}
            disabled={songs.length === 0}
            className="px-2.5 py-1 rounded-lg bg-accent-soft hover:bg-accent hover:text-accent-ink border border-accent-border text-accent text-xs font-bold flex items-center gap-1.5 transition-all active:scale-95"
          >
            <Shuffle className="w-3.5 h-3.5" />
            <span>Shuffle</span>
          </button>
        </div>

        {isLoading ? (
          <div className="py-6 text-xs text-ink-subtle">Loading your lyric journal...</div>
        ) : randomSpark ? (
          <div className="pt-3 space-y-3">
            <blockquote className="font-serif text-sm sm:text-base text-ink leading-relaxed space-y-0.5 pl-3 border-l-2 border-accent-border italic">
              {randomSpark.snippetLines.map((line) => (
                <p key={line.lineIndex}>{line.text}</p>
              ))}
            </blockquote>

            <div className="flex items-center justify-between gap-2 pt-1 flex-wrap">
              <p className="text-xs text-ink-muted">
                — <strong className="text-ink">{randomSpark.song.trackName}</strong>,{' '}
                <span>{randomSpark.song.artistName}</span>
              </p>

              <button
                type="button"
                onClick={() =>
                  onOpenSongAtLine(
                    randomSpark.song,
                    randomSpark.lineIndex,
                    randomSpark.snippetLines.map((l) => l.text)
                  )
                }
                className="px-3 py-1.5 rounded-xl bg-accent hover:bg-accent-hover text-accent-ink text-xs font-bold flex items-center gap-1.5 shadow-sm active:scale-95 transition-all"
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>Open Song</span>
              </button>
            </div>
          </div>
        ) : (
          <p className="pt-3 text-xs text-ink-muted">
            No matching lyrics in this filter. Try clearing the artist or favorites filter.
          </p>
        )}
      </div>

      {/* Matching Snippets List */}
      {hasActiveSearch && (
        <div className="space-y-2.5 pt-1">
          <div className="flex items-center justify-between px-0.5">
            <p className="text-xs font-semibold text-ink-muted">
              Found <strong className="text-accent">{snippetMatches.length}</strong>{' '}
              {snippetMatches.length === 1 ? 'snippet' : 'snippets'}
              {activeMoodLabel ? ` for ${activeMoodLabel}` : ''}
              {query.trim() ? ` matching "${query.trim()}"` : ''}
            </p>
          </div>

          {snippetMatches.length === 0 ? (
            <div className="bg-surface border border-paper-border rounded-2xl p-6 text-center space-y-1.5">
              <p className="text-sm font-bold text-ink">No matching lyric lines found</p>
              <p className="text-xs text-ink-muted">
                Try a different word, mood chip, or switch to All Artists.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {snippetMatches.map((match) => (
                <div
                  key={match.id}
                  onClick={() =>
                    onOpenSongAtLine(match.song, match.lineIndex, match.matchedTerms)
                  }
                  className="bg-surface hover:bg-elevated border border-paper-border hover:border-accent-border border-l-4 border-l-accent rounded-r-2xl rounded-l-md p-3.5 space-y-2.5 cursor-pointer transition-all shadow-sm active:scale-[0.99]"
                >
                  <div className="font-serif text-sm leading-relaxed space-y-0.5">
                    {match.snippetLines.map((line) => (
                      <p
                        key={line.lineIndex}
                        className={
                          line.isMatchLine
                            ? 'text-ink font-medium'
                            : 'text-ink-muted text-xs sm:text-sm'
                        }
                      >
                        {line.isMatchLine
                          ? renderHighlightedLine(line.text, match.matchedTerms)
                          : line.text}
                      </p>
                    ))}
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-paper-border/60">
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-ink truncate">
                        {match.song.trackName}
                      </p>
                      <p className="text-[11px] text-ink-muted truncate">
                        {match.song.artistName}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenSongAtLine(match.song, match.lineIndex, match.matchedTerms);
                      }}
                      className="px-3 py-1.5 rounded-xl bg-accent-soft hover:bg-accent hover:text-accent-ink border border-accent-border text-accent text-xs font-bold flex items-center gap-1.5 shrink-0 transition-all active:scale-95"
                    >
                      <BookOpen className="w-3.5 h-3.5" />
                      <span>Open Song</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
