import React, { useState, useEffect, useMemo } from 'react';
import {
  Search, Sparkles, Loader2, BookmarkPlus, AlertCircle, X,
  Users, List, Music2, PlusCircle, ArrowUpDown
} from 'lucide-react';
import { SearchResultItem, Song } from '../types/lyrics';
import {
  searchLrclibDetailed,
  expandLrclibSearch,
  convertSearchResultToSong,
  SearchOptions,
} from '../services/lrclib';
import { saveSong, getLocalSongs, db } from '../services/db';
import { SongCard } from './SongCard';
import { useBackOverlay } from '../utils/navigationHistory';
import confetti from 'canvas-confetti';

interface SearchLyricsProps {
  onSelectSong: (song: Song) => void;
  isOnline: boolean;
}

type SearchMode = 'artist' | 'song';

const SEARCH_MODE_STORAGE_KEY = 'lyricvault_lookup_search_mode_v1';

export const SearchLyrics: React.FC<SearchLyricsProps> = ({ onSelectSong, isOnline }) => {
  const [searchMode, setSearchMode] = useState<SearchMode>(() => {
    try {
      const saved = localStorage.getItem(SEARCH_MODE_STORAGE_KEY);
      if (saved === 'artist' || saved === 'song') return saved;
    } catch {
      // Ignore storage error
    }
    return 'artist';
  });
  const [query, setQuery] = useState('');

  const [results, setResults] = useState<SearchResultItem[]>([]);
  const [duplicatesRemoved, setDuplicatesRemoved] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [isExpanding, setIsExpanding] = useState(false);
  const [expansionBatch, setExpansionBatch] = useState(0);
  const [hasMoreBatches, setHasMoreBatches] = useState(true);
  const [lastExpandedAdded, setLastExpandedAdded] = useState<number | null>(null);
  const [activeSearchOpts, setActiveSearchOpts] = useState<SearchOptions>({});

  const [sortByTitle, setSortByTitle] = useState(false);
  const [withinResultsFilter, setWithinResultsFilter] = useState('');

  const [error, setError] = useState<string | null>(null);
  const [savedSongIds, setSavedSongIds] = useState<Set<string>>(new Set());
  const [previewItem, setPreviewItem] = useState<SearchResultItem | null>(null);
  useBackOverlay(Boolean(previewItem), () => setPreviewItem(null));
  const [searchHistory, setSearchHistory] = useState<{ query: string; mode?: SearchMode }[]>([]);

  // Load saved song IDs from IndexedDB
  useEffect(() => {
    loadSavedSongIds();
    loadSearchHistory();
  }, []);

  const loadSavedSongIds = async () => {
    const songs = await getLocalSongs();
    setSavedSongIds(new Set(songs.map(s => s.id)));
  };

  const loadSearchHistory = async () => {
    try {
      const history = await db.searchHistory.orderBy('timestamp').reverse().limit(20).toArray();
      const seen = new Set<string>();
      const unique: { query: string; mode?: SearchMode }[] = [];
      for (const h of history) {
        const cleanQuery = h.query.trim();
        if (!cleanQuery) continue;
        const key = `${h.mode || 'any'}::${cleanQuery.toLowerCase()}`;
        if (!seen.has(key)) {
          seen.add(key);
          unique.push({ query: cleanQuery, mode: h.mode });
          if (unique.length >= 6) break;
        }
      }
      setSearchHistory(unique);
    } catch (e) {
      console.error(e);
    }
  };

  const persistSearchMode = (nextMode: SearchMode) => {
    setSearchMode(nextMode);
    try {
      localStorage.setItem(SEARCH_MODE_STORAGE_KEY, nextMode);
    } catch {
      // Ignore storage error
    }
  };

  const handleSearch = async (overrideOpts?: SearchOptions, overrideMode?: SearchMode) => {
    const effectiveMode = overrideMode ?? searchMode;
    const trimmed = query.trim();
    const opts: SearchOptions =
      overrideOpts ||
      (effectiveMode === 'artist' ? { artistName: trimmed } : { trackName: trimmed });

    const hasInput = Boolean(opts.query || opts.artistName || opts.trackName);
    if (!hasInput) return;

    if (!isOnline) {
      setError('You are currently offline. Please connect to the internet to search LRCLIB or check your saved Index.');
      return;
    }

    setIsLoading(true);
    setError(null);
    setExpansionBatch(0);
    setHasMoreBatches(true);
    setLastExpandedAdded(null);
    setWithinResultsFilter('');
    setActiveSearchOpts(opts);

    const historyLabel = [opts.artistName, opts.trackName, opts.query].filter(Boolean).join(' — ');
    const historyMode: SearchMode | undefined = opts.artistName && !opts.trackName
      ? 'artist'
      : opts.trackName && !opts.artistName
        ? 'song'
        : undefined;

    try {
      if (historyLabel) {
        await db.searchHistory.add({
          query: historyLabel,
          mode: historyMode,
          timestamp: Date.now(),
        });
        loadSearchHistory();
      }

      const response = await searchLrclibDetailed(opts);
      setResults(response.results);
      setDuplicatesRemoved(response.duplicatesRemoved);

      if (response.results.length === 0) {
        setError(`No lyrics found for "${historyLabel}". Try switching between By Artist and By Song or adjusting the spelling.`);
      }
    } catch (err: any) {
      setError(err.message || 'Failed to fetch lyrics from LRCLIB.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleChangeSearchMode = (nextMode: SearchMode) => {
    persistSearchMode(nextMode);
    const trimmed = query.trim();
    if (trimmed && (results.length > 0 || error)) {
      const nextOpts: SearchOptions =
        nextMode === 'artist' ? { artistName: trimmed } : { trackName: trimmed };
      handleSearch(nextOpts, nextMode);
    } else {
      setError(null);
    }
  };

  const handleExpandMore = async () => {
    if (isExpanding || !isOnline) return;
    setIsExpanding(true);
    setError(null);

    try {
      const { mergedResults, newlyAddedCount, hasMoreBatches: more } = await expandLrclibSearch(
        activeSearchOpts,
        results,
        expansionBatch
      );
      setResults(mergedResults);
      setLastExpandedAdded(newlyAddedCount);
      setExpansionBatch(prev => prev + 1);
      setHasMoreBatches(more);
    } catch (err: any) {
      setError(err.message || 'Failed to load additional songs from LRCLIB.');
    } finally {
      setIsExpanding(false);
    }
  };

  const displayedResults = useMemo(() => {
    let list = [...results];
    const filter = withinResultsFilter.trim().toLowerCase();
    if (filter) {
      list = list.filter(
        item =>
          item.trackName.toLowerCase().includes(filter) ||
          item.artistName.toLowerCase().includes(filter) ||
          (item.albumName || '').toLowerCase().includes(filter)
      );
    }
    if (sortByTitle) {
      list.sort((a, b) => a.trackName.localeCompare(b.trackName));
    }
    return list;
  }, [results, withinResultsFilter, sortByTitle]);

  const handleSaveSong = async (result: SearchResultItem) => {
    const song = convertSearchResultToSong(result);
    await saveSong(song);
    setSavedSongIds(prev => new Set([...prev, song.id]));

    // Trigger subtle celebratory confetti
    try {
      confetti({
        particleCount: 30,
        spread: 45,
        origin: { y: 0.85 },
        colors: ['#9A5B2F', '#C98B56', '#4E6E58', '#D4B494']
      });
    } catch (e) {}
  };

  const handleSaveAll = async () => {
    for (const res of displayedResults) {
      const song = convertSearchResultToSong(res);
      await saveSong(song);
    }
    await loadSavedSongIds();
    try {
      confetti({
        particleCount: 70,
        spread: 70,
        origin: { y: 0.7 },
        colors: ['#9A5B2F', '#C98B56', '#4E6E58', '#D4B494']
      });
    } catch (e) {}
  };

  const quickArtistPicks = ['The Beatles', 'Eagles', 'Queen', 'Fleetwood Mac', 'Led Zeppelin'];
  const quickSongPicks = ['Blackbird', 'Hotel California', 'Bohemian Rhapsody', 'Landslide', 'Stairway to Heaven'];

  return (
    <div className="p-3 sm:p-4 max-w-2xl mx-auto space-y-3.5 pb-36 animate-fade-in">
      {/* Mirrored "By Artist | By Song" Header Switch + Search Bar */}
      <div className="space-y-2.5">
        <div className="grid grid-cols-2 gap-1.5 bg-surface border border-paper-border rounded-2xl p-1 shadow-sm">
          <button
            type="button"
            onClick={() => handleChangeSearchMode('artist')}
            className={`py-2 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-all active:scale-98 ${
              searchMode === 'artist'
                ? 'bg-accent text-accent-ink shadow-sm'
                : 'text-ink-muted hover:text-ink hover:bg-inset/60'
            }`}
          >
            <Users className="w-4 h-4 shrink-0" />
            <span>By Artist</span>
          </button>
          <button
            type="button"
            onClick={() => handleChangeSearchMode('song')}
            className={`py-2 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-all active:scale-98 ${
              searchMode === 'song'
                ? 'bg-accent text-accent-ink shadow-sm'
                : 'text-ink-muted hover:text-ink hover:bg-inset/60'
            }`}
          >
            <List className="w-4 h-4 shrink-0" />
            <span>By Song</span>
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSearch();
          }}
          className="relative flex items-center"
        >
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              searchMode === 'artist'
                ? 'Look up artist name (e.g. Eagles, The Beatles)...'
                : 'Look up song title or lyrics (e.g. Hotel California)...'
            }
            className="w-full bg-elevated border border-paper-border focus:border-accent rounded-xl py-2.5 pl-9 pr-28 text-xs text-ink placeholder-ink-subtle focus:outline-none focus:ring-2 focus:ring-accent/20 shadow-sm"
          />
          <Search className="w-3.5 h-3.5 text-ink-subtle absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />

          <div className="absolute right-1.5 top-1/2 -translate-y-1/2 flex items-center gap-1">
            {query && (
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setResults([]);
                  setError(null);
                  setLastExpandedAdded(null);
                }}
                aria-label="Clear search"
                className="p-1 text-ink-subtle hover:text-ink rounded-lg"
                title="Clear search"
              >
                <X className="w-4 h-4" />
              </button>
            )}

            <button
              type="submit"
              disabled={isLoading || !query.trim()}
              className="px-3 py-1.5 rounded-lg bg-accent hover:bg-accent-hover disabled:opacity-50 text-accent-ink font-bold text-xs flex items-center gap-1 transition-all active:scale-95 shadow-sm"
            >
              {isLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : 'Search'}
            </button>
          </div>
        </form>
      </div>

      {/* Search History & Suggested Searches */}
      {results.length === 0 && !isLoading && (
        <div className="space-y-4 pt-2">
          {searchHistory.length > 0 && (
            <div>
              <p className="text-xs font-semibold text-ink-muted mb-2 flex items-center gap-1.5">
                <span>Recent Searches</span>
              </p>
              <div className="flex flex-wrap gap-2">
                {searchHistory.map((item, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => {
                      if (item.mode) {
                        persistSearchMode(item.mode);
                        setQuery(item.query);
                        handleSearch(
                          item.mode === 'artist'
                            ? { artistName: item.query }
                            : { trackName: item.query },
                          item.mode
                        );
                      } else if (item.query.includes(' — ')) {
                        const cleaned = item.query.replace(/\s*—\s*/g, ' ');
                        setQuery(cleaned);
                        handleSearch({ query: cleaned });
                      } else {
                        setQuery(item.query);
                        handleSearch(
                          searchMode === 'artist'
                            ? { artistName: item.query }
                            : { trackName: item.query },
                          searchMode
                        );
                      }
                    }}
                    className="px-3 py-1.5 rounded-xl bg-surface hover:bg-inset border border-paper-border text-xs text-ink transition-colors flex items-center gap-1.5"
                  >
                    {item.mode === 'artist' && <Users className="w-3 h-3 text-accent shrink-0" />}
                    {item.mode === 'song' && <Music2 className="w-3 h-3 text-sage shrink-0" />}
                    <span>{item.query}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          <div>
            <p className="text-xs font-semibold text-ink-muted mb-2 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-accent" />
              <span>
                {searchMode === 'artist' ? 'Popular Artist Catalogs' : 'Suggested Song Lookups'}
              </span>
            </p>
            <div className="flex flex-wrap gap-2">
              {(searchMode === 'artist' ? quickArtistPicks : quickSongPicks).map((pick, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => {
                    setQuery(pick);
                    handleSearch(
                      searchMode === 'artist' ? { artistName: pick } : { trackName: pick },
                      searchMode
                    );
                  }}
                  className="px-3 py-1.5 rounded-xl bg-surface hover:bg-accent-soft border border-paper-border hover:border-accent-border text-xs text-ink hover:text-accent transition-all"
                >
                  {pick}
                </button>
              ))}
            </div>
          </div>

          <div className="bg-surface border border-paper-border rounded-2xl p-4 mt-6 shadow-sm">
            <div className="flex items-center gap-2 text-accent font-serif font-bold text-sm mb-1">
              <Sparkles className="w-4 h-4" />
              <span>
                {searchMode === 'artist'
                  ? 'Expanded Artist Catalog Search'
                  : 'Title & Lyric Line Matching'}
              </span>
            </div>
            <p className="text-xs text-ink-muted leading-relaxed">
              {searchMode === 'artist'
                ? 'Automatically removes duplicate album/remaster versions and pulls multiple batches from LRCLIB so you can browse 50–100+ unique songs per artist.'
                : 'Finds clean lyric sheets by song title or remembered phrase while filtering out duplicate remasters automatically.'}
            </p>
          </div>
        </div>
      )}

      {/* Error Message */}
      {error && (
        <div className="bg-rust-soft border border-rust-border rounded-2xl p-3.5 text-xs text-rust flex items-start gap-2.5">
          <AlertCircle className="w-4 h-4 text-rust shrink-0 mt-0.5" />
          <div className="flex-1">{error}</div>
        </div>
      )}

      {/* Loading Skeleton */}
      {isLoading && (
        <div className="space-y-3 pt-2">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-20 bg-surface rounded-2xl animate-pulse border border-paper-border" />
          ))}
        </div>
      )}

      {/* Results Header with Deduplication Stats, Sort Toggle & Batch Save */}
      {results.length > 0 && !isLoading && (
        <div className="space-y-2.5 pt-1">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div>
              <p className="text-xs font-medium text-ink-muted">
                Showing <span className="text-accent font-bold">{displayedResults.length}</span> unique songs
                {duplicatesRemoved > 0 && (
                  <span className="text-ink-subtle text-[11px] ml-1.5">
                    ({duplicatesRemoved} duplicate remasters hidden)
                  </span>
                )}
              </p>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                onClick={() => setSortByTitle(!sortByTitle)}
                className={`text-xs font-semibold flex items-center gap-1 px-2.5 py-1 rounded-lg border transition-colors ${
                  sortByTitle
                    ? 'bg-accent-soft border-accent-border text-accent'
                    : 'bg-surface border-paper-border text-ink-muted hover:text-ink'
                }`}
              >
                <ArrowUpDown className="w-3.5 h-3.5" />
                {sortByTitle ? 'Sorted A–Z' : 'Sort A–Z'}
              </button>

              <button
                onClick={handleSaveAll}
                className="text-xs text-sage font-semibold flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-sage-soft border border-sage-border hover:opacity-90"
              >
                <BookmarkPlus className="w-3.5 h-3.5" />
                Save All ({displayedResults.length})
              </button>
            </div>
          </div>

          {results.length > 10 && (
            <div className="relative">
              <input
                type="text"
                value={withinResultsFilter}
                onChange={(e) => setWithinResultsFilter(e.target.value)}
                placeholder={`Filter within these ${results.length} results by song title...`}
                className="w-full bg-elevated border border-paper-border rounded-xl py-2 pl-3 pr-8 text-xs text-ink placeholder-ink-subtle focus:outline-none focus:border-accent"
              />
              {withinResultsFilter && (
                <button
                  onClick={() => setWithinResultsFilter('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-ink-subtle hover:text-ink"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* Search Results List */}
      <div className="space-y-2.5">
        {displayedResults.map((item) => {
          const isSaved = savedSongIds.has(String(item.id));
          return (
            <div key={item.id} className="relative">
              <SongCard
                song={item}
                isSaved={isSaved}
                onSelect={() => {
                  const songObj = convertSearchResultToSong(item);
                  onSelectSong(songObj);
                }}
                onSave={() => handleSaveSong(item)}
              />
            </div>
          );
        })}
      </div>

      {/* Load More / Expand Catalog Button */}
      {results.length > 0 && !isLoading && (
        <div className="pt-2 space-y-2 text-center">
          {lastExpandedAdded !== null && (
            <p className="text-xs text-sage font-semibold">
              {lastExpandedAdded > 0
                ? `+${lastExpandedAdded} additional unique songs added!`
                : 'No additional new songs found in this batch — try clicking again for the next letter range.'}
            </p>
          )}

          {hasMoreBatches ? (
            <button
              onClick={handleExpandMore}
              disabled={isExpanding}
              className="w-full py-3.5 px-4 rounded-2xl bg-surface hover:bg-accent-soft border border-accent-border text-accent font-bold text-xs flex items-center justify-center gap-2 active:scale-98 transition-all shadow-sm"
            >
              {isExpanding ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin text-accent" />
                  <span>Searching LRCLIB for more songs...</span>
                </>
              ) : (
                <>
                  <PlusCircle className="w-4 h-4 text-accent" />
                  <span>
                    Find More Songs on LRCLIB (Batch {expansionBatch + 1} of 4)
                  </span>
                </>
              )}
            </button>
          ) : (
            <p className="text-xs text-ink-subtle py-2">
              All A–Z catalog batches have been searched ({results.length} unique songs found).
            </p>
          )}
        </div>
      )}

      {/* Lyric Preview Modal */}
      {previewItem && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in">
          <div className="bg-elevated border border-paper-border rounded-3xl w-full max-w-lg max-h-[80vh] flex flex-col shadow-2xl">
            <div className="p-4 border-b border-paper-border flex items-center justify-between">
              <div>
                <h3 className="font-serif font-bold text-ink text-sm">{previewItem.trackName}</h3>
                <p className="text-xs text-ink-muted">{previewItem.artistName}</p>
              </div>
              <button
                onClick={() => setPreviewItem(null)}
                className="p-1 rounded-full text-ink-muted hover:text-ink"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 overflow-y-auto font-serif text-sm text-ink whitespace-pre-wrap leading-relaxed flex-1">
              {previewItem.syncedLyrics || previewItem.plainLyrics || 'No lyrics available.'}
            </div>
            <div className="p-4 border-t border-paper-border flex items-center justify-end gap-2">
              <button
                onClick={() => {
                  handleSaveSong(previewItem);
                  setPreviewItem(null);
                }}
                className="px-4 py-2 rounded-xl bg-accent hover:bg-accent-hover text-accent-ink font-semibold text-xs flex items-center gap-1.5"
              >
                <BookmarkPlus className="w-4 h-4" /> Save Locally
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
