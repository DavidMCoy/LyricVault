import React, { useState, useEffect, useMemo } from 'react';
import {
  Plus,
  Search,
  Star,
  Music,
  FileUp,
  FolderPlus,
  Users,
  List,
  ChevronDown,
  ChevronRight,
  BookOpen,
  X,
  ArrowUp,
} from 'lucide-react';
import { Song } from '../types/lyrics';
import { searchLocalSongs, deleteSong, toggleFavorite } from '../services/db';
import { importLrcFile } from '../utils/exportImport';
import {
  getArtistFingerprint,
  canonicalizeArtistDisplayName,
  computeArtistSortName,
  computeTrackSortName,
  getSortBucketLetter,
} from '../utils/artistNormalizer';
import { SongCard } from './SongCard';

interface LibraryViewProps {
  onSelectSong: (song: Song) => void;
  onEditSong: (song: Song) => void;
  onCreateNew: () => void;
  onOpenPlaylists: () => void;
  onAddToPlaylist: (song: Song) => void;
  openSongs?: Song[];
  activeSongId?: string;
  onCloseOpenSong?: (songId: string, e: React.MouseEvent) => void;
}

type ViewMode = 'grouped' | 'flat';

const VIEW_MODE_STORAGE_KEY = 'lyricvault_index_view_mode_v1';

const ALPHABET_TABS = [
  'ALL', '★', 'A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M',
  'N', 'O', 'P', 'Q', 'R', 'S', 'T', 'U', 'V', 'W', 'X', 'Y', 'Z', '#',
];

const TAB_COLORS = [
  'border-t-[#9A5B2F]',
  'border-t-[#4E6E58]',
  'border-t-[#5B6F82]',
  'border-t-[#A3473C]',
  'border-t-[#7A627E]',
];

export const LibraryView: React.FC<LibraryViewProps> = ({
  onSelectSong,
  onEditSong,
  onCreateNew,
  onOpenPlaylists,
  onAddToPlaylist,
  openSongs = [],
  activeSongId,
  onCloseOpenSong,
}) => {
  const [songs, setSongs] = useState<Song[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeLetter, setActiveLetter] = useState<string>('ALL');
  const [viewMode, setViewMode] = useState<ViewMode>(() => {
    try {
      const saved = localStorage.getItem(VIEW_MODE_STORAGE_KEY);
      if (saved === 'flat' || saved === 'grouped') return saved;
    } catch {
      // Ignore storage error
    }
    return 'grouped';
  });
  const [expandedArtists, setExpandedArtists] = useState<Set<string>>(new Set());
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    loadSongs();
  }, [searchQuery]);

  const loadSongs = async () => {
    setIsLoading(true);
    try {
      const list = await searchLocalSongs(searchQuery);
      setSongs(list);
    } catch (e) {
      console.error(e);
    } finally {
      setIsLoading(false);
    }
  };

  // Helper to get the effective sort tag for a song (either by Artist Sort Tag or Track Sort Tag)
  const getSongSortTag = (song: Song, mode: ViewMode): string => {
    if (mode === 'grouped') {
      return computeArtistSortName(song.artistName, song.artistSortName);
    }
    return computeTrackSortName(song.trackName, song.trackSortName);
  };

  // Determine which alphabet letters exist in current song list using dedicated sort metadata tags
  const availableLetters = useMemo(() => {
    const set = new Set<string>(['ALL']);
    if (songs.some((s) => s.isFavorite)) set.add('★');
    for (const s of songs) {
      const sortTag = getSongSortTag(s, viewMode);
      set.add(getSortBucketLetter(sortTag));
    }
    return set;
  }, [songs, viewMode]);

  const handleChangeViewMode = (nextMode: ViewMode) => {
    setViewMode(nextMode);
    try {
      localStorage.setItem(VIEW_MODE_STORAGE_KEY, nextMode);
    } catch {
      // Ignore storage error
    }
    if (activeLetter !== 'ALL' && activeLetter !== '★') {
      const hasMatch = songs.some(
        (s) => getSortBucketLetter(getSongSortTag(s, nextMode)) === activeLetter
      );
      if (!hasMatch) {
        setActiveLetter('ALL');
      }
    }
  };

  // Filter songs by selected notebook tab (ALL, ★, A-Z, #) using sort metadata tag
  const filteredSongs = useMemo(() => {
    if (activeLetter === 'ALL') return songs;
    if (activeLetter === '★') return songs.filter((s) => s.isFavorite);
    return songs.filter((s) => {
      const sortTag = getSongSortTag(s, viewMode);
      return getSortBucketLetter(sortTag) === activeLetter;
    });
  }, [songs, activeLetter, viewMode]);

  // Group songs by normalized Artist Fingerprint and sort by dedicated `artistSortName`
  const artistGroups = useMemo(() => {
    const map = new Map<
      string,
      {
        fingerprint: string;
        displayName: string;
        sortName: string;
        songs: Song[];
      }
    >();

    for (const song of filteredSongs) {
      const fp = getArtistFingerprint(song.artistName);
      const canonicalDisplay = canonicalizeArtistDisplayName(song.artistName);
      const sortName = computeArtistSortName(canonicalDisplay, song.artistSortName);

      if (!map.has(fp)) {
        map.set(fp, {
          fingerprint: fp,
          displayName: canonicalDisplay,
          sortName,
          songs: [],
        });
      }
      map.get(fp)!.songs.push(song);
    }

    // Sort songs inside each artist by dedicated Track Sort Tag (A-Z)
    for (const group of map.values()) {
      group.songs.sort((a, b) => {
        const sortA = computeTrackSortName(a.trackName, a.trackSortName);
        const sortB = computeTrackSortName(b.trackName, b.trackSortName);
        return sortA.localeCompare(sortB, undefined, { sensitivity: 'base' });
      });
    }

    // Sort artist groups alphabetically by dedicated `sortName` (A-Z)
    const sortedGroups = Array.from(map.values()).sort((a, b) =>
      a.sortName.localeCompare(b.sortName, undefined, { sensitivity: 'base' })
    );

    return sortedGroups.map((g) => ({
      key: g.fingerprint,
      artist: g.displayName,
      sortName: g.sortName,
      songs: g.songs,
      count: g.songs.length,
    }));
  }, [filteredSongs]);

  // Flat list sorted by dedicated Track Sort Tag (`trackSortName`)
  const flatSortedSongs = useMemo(() => {
    return [...filteredSongs].sort((a, b) => {
      const sortA = computeTrackSortName(a.trackName, a.trackSortName);
      const sortB = computeTrackSortName(b.trackName, b.trackSortName);
      return sortA.localeCompare(sortB, undefined, { sensitivity: 'base' });
    });
  }, [filteredSongs]);

  const toggleArtistExpand = (artistKey: string) => {
    setExpandedArtists((prev) => {
      const next = new Set(prev);
      if (next.has(artistKey)) {
        next.delete(artistKey);
      } else {
        next.add(artistKey);
      }
      return next;
    });
  };

  const isFiltering = searchQuery.trim().length > 0;

  const isAnyVisibleExpanded = useMemo(
    () => isFiltering || artistGroups.some((g) => expandedArtists.has(g.key)),
    [artistGroups, expandedArtists, isFiltering]
  );

  const handleToggleExpandAll = () => {
    if (isAnyVisibleExpanded) {
      setExpandedArtists(new Set());
    } else {
      setExpandedArtists(new Set(artistGroups.map((g) => g.key)));
    }
  };

  const handleDelete = async (id: string) => {
    if (window.confirm('Delete this song from your offline notebook?')) {
      await deleteSong(id);
      loadSongs();
    }
  };

  const handleToggleFav = async (id: string) => {
    await toggleFavorite(id);
    loadSongs();
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const imported = await importLrcFile(file);
      await loadSongs();
      onSelectSong(imported);
    } catch (err: any) {
      alert('Failed to import file: ' + err.message);
    }
  };

  return (
    <div className="p-3 sm:p-4 max-w-3xl mx-auto space-y-3.5 pb-36 animate-fade-in">
      {/* Open Song Notebook Tabs Strip */}
      {openSongs.length > 0 && (
        <div className="bg-surface border border-paper-border rounded-2xl p-2.5 shadow-sm">
          <div className="text-xs font-bold uppercase tracking-wider text-ink-muted px-2 pb-2 flex items-center justify-between">
            <span className="flex items-center gap-1.5">
              <BookOpen className="w-3.5 h-3.5 text-accent" />
              Open Lyric Tabs ({openSongs.length})
            </span>
            <span className="text-ink-subtle text-[11px]">Tap to open sheet</span>
          </div>
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {openSongs.map((s, idx) => {
              const isCurrent = s.id === activeSongId;
              const colorClass = TAB_COLORS[idx % TAB_COLORS.length];
              return (
                <div
                  key={s.id}
                  onClick={() => onSelectSong(s)}
                  className={`group flex items-center gap-3 pl-4 pr-2.5 py-2.5 rounded-t-2xl rounded-b-lg border-t-[3px] border-x border-b cursor-pointer shrink-0 max-w-[260px] transition-all ${colorClass} ${
                    isCurrent
                      ? 'bg-elevated border-x-paper-border border-b-paper-border text-ink font-bold shadow-sm'
                      : 'bg-inset/70 border-x-paper-border/70 border-b-paper-border/70 text-ink-muted hover:text-ink hover:bg-elevated/60'
                  }`}
                >
                  <span className="text-sm leading-tight truncate">{s.trackName}</span>
                  {onCloseOpenSong && (
                    <button
                      onClick={(e) => onCloseOpenSong(s.id, e)}
                      className="p-1.5 rounded-lg bg-inset hover:bg-rust-soft text-ink-muted hover:text-rust active:scale-90 transition-all shrink-0"
                      title="Close tab"
                    >
                      <X className="w-4 h-4 stroke-[2.5]" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Top Action Bar */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2">
          <label className="cursor-pointer px-3 py-1.5 rounded-xl bg-surface hover:bg-inset border border-paper-border text-xs font-semibold text-ink flex items-center gap-1.5 active:scale-95 transition-all shadow-sm">
            <FileUp className="w-3.5 h-3.5 text-accent" />
            Import Text / .LRC
            <input
              type="file"
              accept=".txt,.lrc"
              onChange={handleImportFile}
              className="hidden"
            />
          </label>

          <button
            onClick={onCreateNew}
            className="px-3 py-1.5 rounded-xl bg-accent hover:bg-accent-hover text-accent-ink text-xs font-bold flex items-center gap-1.5 active:scale-95 transition-all shadow-sm"
          >
            <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
            New Lyric Sheet
          </button>
        </div>

        <button
          onClick={onOpenPlaylists}
          className="px-3 py-1.5 rounded-xl bg-surface hover:bg-accent-soft border border-paper-border text-xs font-bold text-accent flex items-center gap-1.5 active:scale-95 transition-all shadow-sm"
        >
          <FolderPlus className="w-3.5 h-3.5" />
          Setlists
        </button>
      </div>

      {/* Prominent Labeled "By Artist | By Song" Index Switch + Filter Box */}
      <div className="space-y-2.5">
        <div className="grid grid-cols-2 gap-1.5 bg-surface border border-paper-border rounded-2xl p-1 shadow-sm">
          <button
            type="button"
            onClick={() => handleChangeViewMode('grouped')}
            className={`py-2 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-all active:scale-98 ${
              viewMode === 'grouped'
                ? 'bg-accent text-accent-ink shadow-sm'
                : 'text-ink-muted hover:text-ink hover:bg-inset/60'
            }`}
          >
            <Users className="w-4 h-4 shrink-0" />
            <span>By Artist</span>
          </button>
          <button
            type="button"
            onClick={() => handleChangeViewMode('flat')}
            className={`py-2 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-all active:scale-98 ${
              viewMode === 'flat'
                ? 'bg-accent text-accent-ink shadow-sm'
                : 'text-ink-muted hover:text-ink hover:bg-inset/60'
            }`}
          >
            <List className="w-4 h-4 shrink-0" />
            <span>By Song</span>
          </button>
        </div>

        <div className="relative">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={
              viewMode === 'grouped'
                ? 'Filter by artist, song title, or lyric line...'
                : 'Filter songs A–Z by title, artist, or lyrics...'
            }
            className="w-full bg-elevated border border-paper-border focus:border-accent rounded-xl py-2.5 pl-9 pr-8 text-xs text-ink placeholder-ink-subtle focus:outline-none focus:ring-2 focus:ring-accent/20 shadow-sm"
          />
          <Search className="w-3.5 h-3.5 text-ink-subtle absolute left-3 top-1/2 -translate-y-1/2" />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              aria-label="Clear filter"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-ink-subtle hover:text-ink"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Notebook Binder Layout: Main Content + Right-Hand A-Z Index Tabs */}
      <div className="flex gap-2 items-start">
        {/* Left/Center Notebook Page Area */}
        <div className="flex-1 min-w-0 bg-surface border border-paper-border rounded-2xl p-3 shadow-sm">
          {/* Active Divider Header */}
          <div className="flex items-center justify-between gap-2 flex-wrap border-b border-paper-border pb-2.5 mb-3">
            <div className="flex items-center gap-2 min-w-0">
              <span className="px-2.5 py-0.5 rounded-lg bg-accent text-accent-ink font-extrabold text-xs shadow-sm shrink-0">
                {activeLetter === 'ALL' ? 'ALL' : activeLetter === '★' ? '★ FAVORITES' : `TAB ${activeLetter}`}
              </span>
              <span className="text-xs text-ink-muted">
                {viewMode === 'grouped' ? (
                  <>
                    <strong className="text-ink">{artistGroups.length}</strong> Artists •{' '}
                    <strong className="text-ink">{filteredSongs.length}</strong> Songs
                  </>
                ) : (
                  <>
                    <strong className="text-ink">{flatSortedSongs.length}</strong> Songs
                  </>
                )}
              </span>
            </div>

            {viewMode === 'grouped' && artistGroups.length > 0 && !isFiltering && (
              <button
                onClick={handleToggleExpandAll}
                className="px-2 py-0.5 rounded-lg bg-accent-soft border border-accent-border text-[11px] font-bold text-accent hover:bg-accent hover:text-accent-ink whitespace-nowrap active:scale-95 transition-all"
              >
                {isAnyVisibleExpanded ? 'Collapse All' : 'Expand All'}
              </button>
            )}
          </div>

          {/* Empty State */}
          {filteredSongs.length === 0 && !isLoading ? (
            <div className="py-10 text-center space-y-2.5">
              <div className="w-11 h-11 rounded-2xl bg-inset border border-paper-border flex items-center justify-center mx-auto text-ink-muted">
                <Music className="w-5 h-5" />
              </div>
              <h4 className="font-serif text-sm font-bold text-ink">
                {activeLetter !== 'ALL' ? `No entries under "${activeLetter}"` : 'No songs found'}
              </h4>
              <p className="text-xs text-ink-muted max-w-xs mx-auto">
                {activeLetter !== 'ALL'
                  ? 'Select "ALL" or another letter tab on the right.'
                  : 'Use Look Up to download song lyrics or create a new lyric sheet.'}
              </p>
              {activeLetter !== 'ALL' && (
                <button
                  onClick={() => setActiveLetter('ALL')}
                  className="mt-2 px-3 py-1.5 rounded-xl bg-accent-soft hover:bg-accent hover:text-accent-ink border border-accent-border text-xs font-bold text-accent transition-colors"
                >
                  Show All Songs
                </button>
              )}
            </div>
          ) : viewMode === 'grouped' ? (
            /* Grouped by Canonical Artist -> Sorted by Dedicated Sort Metadata Tag */
            <div className="space-y-2.5">
              {artistGroups.map((group) => {
                // Auto-expand when user is filtering so matching songs reveal immediately
                const isExpanded = isFiltering || expandedArtists.has(group.key);
                const initialLetter = getSortBucketLetter(group.sortName);
                const hasCustomSortLabel =
                  group.sortName.toLowerCase() !== group.artist.toLowerCase();

                return (
                  <div
                    key={group.key}
                    className="bg-elevated border border-paper-border rounded-xl overflow-hidden shadow-sm"
                  >
                    {/* Artist Divider Tab Header */}
                    <div
                      onClick={() => toggleArtistExpand(group.key)}
                      className={`p-3 bg-elevated hover:bg-inset/60 cursor-pointer flex items-center justify-between gap-3 transition-colors ${
                        isExpanded ? 'border-b border-paper-border bg-inset/40' : ''
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <div className="w-7 h-7 rounded-lg bg-accent-soft border border-accent-border text-accent font-serif font-bold text-xs flex items-center justify-center shrink-0">
                          {initialLetter}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <h3 className="font-serif text-sm font-bold text-ink break-words leading-tight">
                              {group.sortName}
                            </h3>
                            {hasCustomSortLabel && (
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-inset border border-paper-border text-ink-muted font-medium">
                                {group.artist}
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-ink-muted mt-0.5">
                            {group.count} {group.count === 1 ? 'lyric sheet' : 'lyric sheets'}
                          </p>
                        </div>
                      </div>

                      <div className="p-1 text-ink-muted">
                        {isExpanded ? (
                          <ChevronDown className="w-4 h-4 text-accent" />
                        ) : (
                          <ChevronRight className="w-4 h-4 text-ink-subtle" />
                        )}
                      </div>
                    </div>

                    {/* Songs for this artist sorted by Track Sort Tag */}
                    {isExpanded && (
                      <div className="p-2.5 space-y-2 bg-inset/40 animate-fade-in">
                        {group.songs.map((song) => (
                          <SongCard
                            key={song.id}
                            song={song}
                            isSaved={true}
                            isFavorite={song.isFavorite}
                            onSelect={() => onSelectSong(song)}
                            onToggleFavorite={() => handleToggleFav(song.id)}
                            onDelete={() => handleDelete(song.id)}
                            onEdit={() => onEditSong(song)}
                            onAddToPlaylist={() => onAddToPlaylist(song)}
                            showSaveButton={false}
                          />
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            /* Flat Alphabetical List by Song Sort Tag */
            <div className="space-y-2.5">
              {flatSortedSongs.map((song) => (
                <SongCard
                  key={song.id}
                  song={song}
                  isSaved={true}
                  isFavorite={song.isFavorite}
                  onSelect={() => onSelectSong(song)}
                  onToggleFavorite={() => handleToggleFav(song.id)}
                  onDelete={() => handleDelete(song.id)}
                  onEdit={() => onEditSong(song)}
                  onAddToPlaylist={() => onAddToPlaylist(song)}
                  showSaveButton={false}
                />
              ))}
            </div>
          )}
        </div>

        {/* Right-Side Physical Address Book / Binder A–Z Index Tabs */}
        <div className="flex flex-col gap-0.5 sticky top-24 z-20 select-none shrink-0">
          {ALPHABET_TABS.map((tab) => {
            const isSelected = activeLetter === tab;
            const hasItems = availableLetters.has(tab);
            const labelTitle =
              tab === 'ALL'
                ? 'Show All (Up to Full Index)'
                : tab === '★'
                ? 'Favorites'
                : `Section ${tab}`;
            return (
              <button
                key={tab}
                onClick={() => {
                  setActiveLetter(tab);
                  setExpandedArtists(new Set());
                }}
                disabled={!hasItems && tab !== 'ALL' && tab !== '★'}
                className={`w-8 h-6 rounded-r-lg border-y border-r text-[10px] font-extrabold flex items-center justify-center transition-all ${
                  isSelected
                    ? 'bg-accent text-accent-ink border-accent shadow-sm scale-105 z-10'
                    : hasItems
                    ? 'bg-surface hover:bg-inset text-ink border-paper-border'
                    : 'bg-inset/40 text-ink-subtle/40 border-paper-border/50 cursor-default'
                }`}
                title={labelTitle}
                aria-label={tab === 'ALL' ? 'Show all entries' : labelTitle}
              >
                {tab === 'ALL' ? (
                  <ArrowUp className="w-3.5 h-3.5 stroke-[2.5]" />
                ) : tab === '★' ? (
                  <Star className="w-3 h-3 fill-current" />
                ) : (
                  tab
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
