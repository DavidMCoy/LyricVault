import React, { useState, useEffect, useMemo } from 'react';
import {
  Plus,
  ListMusic,
  Trash2,
  X,
  Check,
  Play,
  Users,
  Sparkles,
  BookOpen,
  ArrowLeft,
  ChevronRight,
  Search,
} from 'lucide-react';
import { Playlist, Song } from '../types/lyrics';
import { db, importStarterClassicsData, STARTER_PACK_SONG_COUNT } from '../services/db';
import {
  getArtistFingerprint,
  canonicalizeArtistDisplayName,
  computeArtistSortName,
  computeTrackSortName,
} from '../utils/artistNormalizer';
import { useBackOverlay } from '../utils/navigationHistory';
import confetti from 'canvas-confetti';

interface PlaylistsViewProps {
  activePlaylist: Playlist | null;
  onActivePlaylistChange: (playlist: Playlist | null) => void;
  onSelectSong: (song: Song) => void;
  onOpenSetlistAsTabs?: (songs: Song[]) => void;
  onClose?: () => void;
}

export const PlaylistsView: React.FC<PlaylistsViewProps> = ({
  activePlaylist,
  onActivePlaylistChange,
  onSelectSong,
  onOpenSetlistAsTabs,
}) => {
  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [playlistSongs, setPlaylistSongs] = useState<Song[]>([]);
  const [isLoadingSongs, setIsLoadingSongs] = useState(false);
  const [songFilter, setSongFilter] = useState('');
  const [isCreating, setIsCreating] = useState(false);
  useBackOverlay(isCreating, () => setIsCreating(false));
  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [isSyncingStarter, setIsSyncingStarter] = useState(false);

  const activePlaylistId = activePlaylist?.id ?? null;

  const loadPlaylists = async () => {
    const list = await db.playlists.orderBy('updatedAt').reverse().toArray();
    setPlaylists(list);
  };

  useEffect(() => {
    loadPlaylists();
  }, []);

  useEffect(() => {
    if (!activePlaylistId) {
      loadPlaylists();
      setPlaylistSongs([]);
      setSongFilter('');
      setIsLoadingSongs(false);
      return;
    }

    let cancelled = false;
    setSongFilter('');
    setIsLoadingSongs(true);

    (async () => {
      try {
        const fresh = await db.playlists.get(activePlaylistId);
        if (cancelled) return;
        if (!fresh) {
          onActivePlaylistChange(null);
          setPlaylistSongs([]);
          return;
        }
        onActivePlaylistChange(fresh);
        if (fresh.songIds.length === 0) {
          setPlaylistSongs([]);
          return;
        }
        const songs = await db.songs.where('id').anyOf(fresh.songIds).toArray();
        if (cancelled) return;
        const songById = new Map(songs.map((s) => [s.id, s]));
        const ordered = fresh.songIds
          .map((id) => songById.get(id))
          .filter(Boolean) as Song[];
        setPlaylistSongs(ordered);
      } finally {
        if (!cancelled) {
          setIsLoadingSongs(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [activePlaylistId]);

  const handleImportStarterPack = async () => {
    setIsSyncingStarter(true);
    try {
      const count = await importStarterClassicsData();
      await loadPlaylists();
      try {
        confetti({
          particleCount: 50,
          spread: 60,
          origin: { y: 0.8 },
          colors: ['#9A5B2F', '#C98B56', '#4E6E58', '#D4B494']
        });
      } catch (e) {}
      alert(`Imported ${count} copyright-free songs across 4 Starter Playlists!`);
    } catch (err: any) {
      alert('Failed to import: ' + err.message);
    } finally {
      setIsSyncingStarter(false);
    }
  };

  const handleSelectPlaylist = (pl: Playlist) => {
    onActivePlaylistChange(pl);
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const handleBackToList = () => {
    onActivePlaylistChange(null);
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const totalArtistCount = useMemo(() => {
    const fingerprints = new Set<string>();
    for (const song of playlistSongs) {
      fingerprints.add(getArtistFingerprint(song.artistName));
    }
    return fingerprints.size;
  }, [playlistSongs]);

  const filteredPlaylistSongs = useMemo(() => {
    const query = songFilter.trim().toLowerCase();
    if (!query) return playlistSongs;
    return playlistSongs.filter((song) => {
      const trackMatch = song.trackName.toLowerCase().includes(query);
      const artistMatch = song.artistName.toLowerCase().includes(query);
      const albumMatch = Boolean(song.albumName && song.albumName.toLowerCase().includes(query));
      return trackMatch || artistMatch || albumMatch;
    });
  }, [playlistSongs, songFilter]);

  // Group filtered playlist songs by canonical Artist Fingerprint and sort by dedicated Sort Metadata Tags
  const groupedPlaylistSongs = useMemo(() => {
    const map = new Map<string, { sortName: string; displayName: string; songs: Song[] }>();
    for (const song of filteredPlaylistSongs) {
      const fp = getArtistFingerprint(song.artistName);
      const displayName = canonicalizeArtistDisplayName(song.artistName);
      const sortName = computeArtistSortName(displayName, song.artistSortName);
      if (!map.has(fp)) {
        map.set(fp, { sortName, displayName, songs: [] });
      }
      map.get(fp)!.songs.push(song);
    }

    // Sort songs inside artist by Track Sort Tag (A-Z)
    for (const group of map.values()) {
      group.songs.sort((a, b) => {
        const sortA = computeTrackSortName(a.trackName, a.trackSortName);
        const sortB = computeTrackSortName(b.trackName, b.trackSortName);
        return sortA.localeCompare(sortB, undefined, { sensitivity: 'base' });
      });
    }

    // Sort artists alphabetically by Artist Sort Tag (A-Z)
    return Array.from(map.values())
      .sort((a, b) => a.sortName.localeCompare(b.sortName, undefined, { sensitivity: 'base' }))
      .map((g) => [g.sortName, g.songs] as [string, Song[]]);
  }, [filteredPlaylistSongs]);

  const handleCreatePlaylist = async () => {
    if (!newName.trim()) return;

    const newPl: Playlist = {
      id: `pl-${Date.now()}`,
      name: newName.trim(),
      description: newDesc.trim(),
      songIds: [],
      createdAt: Date.now(),
      updatedAt: Date.now(),
      color: '#10b981',
    };

    await db.playlists.add(newPl);
    setNewName('');
    setNewDesc('');
    setIsCreating(false);
    await loadPlaylists();
  };

  const handleDeletePlaylist = async (id: string) => {
    if (window.confirm('Delete this playlist? (Songs will remain in your library)')) {
      await db.playlists.delete(id);
      if (activePlaylist?.id === id) {
        onActivePlaylistChange(null);
        window.scrollTo({ top: 0, behavior: 'auto' });
      }
      await loadPlaylists();
    }
  };

  const handleRemoveSongFromPlaylist = async (songId: string) => {
    if (!activePlaylist) return;
    const updatedIds = activePlaylist.songIds.filter(id => id !== songId);
    const updatedAt = Date.now();
    await db.playlists.update(activePlaylist.id, {
      songIds: updatedIds,
      updatedAt,
    });
    const updated = { ...activePlaylist, songIds: updatedIds, updatedAt };
    onActivePlaylistChange(updated);
    setPlaylistSongs(prev => prev.filter(s => s.id !== songId));
    loadPlaylists();
  };

  const hasStarterPack = playlists.some((p) => p.id === 'pl-starter-pack');

  // Page 2: Dedicated Playlist Detail Page
  if (activePlaylist) {
    return (
      <div className="p-4 max-w-2xl mx-auto space-y-4 pb-36 animate-fade-in">
        {/* Top Nav Row */}
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={handleBackToList}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-surface hover:bg-accent-soft border border-paper-border text-ink text-xs font-bold shadow-sm active:scale-95 transition-all"
          >
            <ArrowLeft className="w-4 h-4 text-accent" />
            <span>All Playlists</span>
          </button>
          <button
            type="button"
            onClick={() => handleDeletePlaylist(activePlaylist.id)}
            aria-label={`Delete ${activePlaylist.name}`}
            title="Delete playlist"
            className="p-2 rounded-xl bg-surface hover:bg-rust-soft border border-paper-border text-ink-subtle hover:text-rust active:scale-95 transition-all"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>

        {/* Playlist Hero / Summary Card */}
        <div className="bg-surface border border-paper-border rounded-2xl p-4 space-y-3 shadow-sm">
          <div className="space-y-1">
            <h2 className="font-serif text-base font-bold text-ink break-words leading-snug">
              {activePlaylist.name}
            </h2>
            {activePlaylist.description && (
              <p className="text-xs text-ink-muted leading-relaxed break-words">
                {activePlaylist.description}
              </p>
            )}
            <p className="text-[11px] font-semibold text-accent pt-0.5">
              {playlistSongs.length} {playlistSongs.length === 1 ? 'song' : 'songs'}
              {playlistSongs.length > 0 &&
                ` • ${totalArtistCount} ${totalArtistCount === 1 ? 'artist' : 'artists'}`}
            </p>
          </div>

          {playlistSongs.length > 0 && (
            <div className="flex items-center gap-2 flex-wrap pt-1">
              {onOpenSetlistAsTabs && (
                <button
                  type="button"
                  onClick={() => onOpenSetlistAsTabs(playlistSongs)}
                  className="px-3 py-1.5 rounded-xl bg-accent hover:bg-accent-hover text-accent-ink font-bold text-xs flex items-center gap-1.5 shrink-0 shadow-sm active:scale-95"
                  title="Open playlist songs as Notebook tabs in order"
                >
                  <BookOpen className="w-3.5 h-3.5" /> Open Playlist in Tabs
                </button>
              )}
              <button
                type="button"
                onClick={() => onSelectSong(playlistSongs[0])}
                className="px-3 py-1.5 rounded-xl bg-sage-soft border border-sage-border text-sage font-bold text-xs flex items-center gap-1.5 shrink-0 active:scale-95"
              >
                <Play className="w-3.5 h-3.5 fill-current" /> First Song
              </button>
            </div>
          )}
        </div>

        {/* Quick Filter Input */}
        {playlistSongs.length > 5 && (
          <div className="space-y-1.5">
            <div className="relative">
              <Search className="w-4 h-4 text-ink-subtle absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={songFilter}
                onChange={(e) => setSongFilter(e.target.value)}
                placeholder="Filter songs or artists in this playlist..."
                className="w-full bg-surface border border-paper-border rounded-xl pl-9 pr-9 py-2 text-xs text-ink placeholder-ink-subtle focus:outline-none focus:border-accent"
              />
              {songFilter && (
                <button
                  type="button"
                  onClick={() => setSongFilter('')}
                  aria-label="Clear filter"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-ink-subtle hover:text-ink rounded-lg"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            {songFilter.trim() && (
              <p className="text-[11px] text-ink-muted px-1">
                Showing {filteredPlaylistSongs.length} of {playlistSongs.length} songs
              </p>
            )}
          </div>
        )}

        {/* Songs Body */}
        {isLoadingSongs ? (
          <p className="text-xs text-ink-muted py-8 text-center">Loading songs...</p>
        ) : playlistSongs.length === 0 ? (
          <div className="bg-surface border border-paper-border rounded-2xl p-6 text-center">
            <p className="text-xs text-ink-muted">
              No songs in this playlist yet. Go to your Index to add songs!
            </p>
          </div>
        ) : groupedPlaylistSongs.length === 0 ? (
          <div className="bg-surface border border-paper-border rounded-2xl p-6 text-center space-y-2.5">
            <p className="text-xs text-ink-muted">
              No songs matching &ldquo;{songFilter}&rdquo; in this playlist.
            </p>
            <button
              type="button"
              onClick={() => setSongFilter('')}
              className="px-3 py-1.5 rounded-xl bg-inset hover:bg-accent-soft border border-paper-border text-xs font-semibold text-ink active:scale-95"
            >
              Clear filter
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            {groupedPlaylistSongs.map(([artist, songs]) => (
              <div key={artist} className="bg-surface border border-paper-border rounded-2xl p-3 space-y-2 shadow-sm">
                <div className="flex items-center gap-2 border-b border-paper-border pb-2">
                  <Users className="w-3.5 h-3.5 text-accent" />
                  <span className="font-serif text-xs font-bold text-ink break-words">{artist}</span>
                  <span className="text-[10px] text-ink-muted">({songs.length})</span>
                </div>

                <div className="space-y-1.5">
                  {songs.map((song) => (
                    <div
                      key={song.id}
                      className="bg-elevated hover:bg-inset/70 border border-paper-border rounded-xl flex items-center justify-between gap-2 transition-colors overflow-hidden"
                    >
                      <button
                        type="button"
                        onClick={() => onSelectSong(song)}
                        className="flex items-center gap-2.5 flex-1 min-w-0 p-2.5 text-left"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="font-serif text-xs font-bold text-ink break-words leading-snug">
                            {song.trackName}
                          </p>
                          {song.albumName && (
                            <p className="text-[10px] text-ink-muted break-words mt-0.5">
                              {song.albumName}
                            </p>
                          )}
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemoveSongFromPlaylist(song.id)}
                        aria-label={`Remove ${song.trackName} from ${activePlaylist.name}`}
                        title="Remove from playlist"
                        className="p-2 mr-1 text-ink-subtle hover:text-rust shrink-0 rounded-lg hover:bg-rust-soft"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  // Page 1: Playlists List Page
  return (
    <div className="p-4 max-w-2xl mx-auto space-y-4 pb-36 animate-fade-in">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-2">
        <h2 className="font-serif text-base font-bold text-ink flex items-center gap-2">
          <ListMusic className="w-5 h-5 text-accent" />
          Playlists
        </h2>
        <div className="flex items-center gap-2">
          {hasStarterPack && (
            <button
              type="button"
              onClick={handleImportStarterPack}
              disabled={isSyncingStarter}
              className="px-2.5 py-1.5 rounded-xl bg-sage-soft hover:opacity-90 border border-sage-border text-sage text-xs font-semibold flex items-center gap-1.5 active:scale-95 transition-all"
              title="Import Copyright-Free Starter Pack"
            >
              <Sparkles className="w-3.5 h-3.5" />
              {isSyncingStarter ? 'Syncing...' : `Sync Starter Pack (${STARTER_PACK_SONG_COUNT})`}
            </button>
          )}
          <button
            type="button"
            onClick={() => setIsCreating(true)}
            className="px-3 py-1.5 rounded-xl bg-accent hover:bg-accent-hover text-accent-ink text-xs font-bold flex items-center gap-1 active:scale-95 shadow-sm"
          >
            <Plus className="w-3.5 h-3.5" />
            New Playlist
          </button>
        </div>
      </div>

      {/* Prominent One-Tap Starter Songbook Callout (for existing upgraders) */}
      {!hasStarterPack && (
        <div className="bg-surface border border-accent-border rounded-2xl p-4 space-y-3 shadow-sm animate-fade-in">
          <div className="flex items-start gap-2.5">
            <Sparkles className="w-5 h-5 text-accent shrink-0 mt-0.5" />
            <div className="space-y-1">
              <h3 className="font-serif text-sm font-bold text-ink">
                Starter Songbook Available ({STARTER_PACK_SONG_COUNT} Copyright-Free Songs)
              </h3>
              <p className="text-xs text-ink-muted leading-relaxed">
                Includes 107 pre-1931 Public Domain standards, blues, folk &amp; hymns plus 20 Modern Indie (CC BY 4.0) tracks across 4 curated playlists. Adds safely without touching your existing songs.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleImportStarterPack}
            disabled={isSyncingStarter}
            className="w-full py-2.5 px-3 rounded-xl bg-accent hover:bg-accent-hover disabled:opacity-60 text-accent-ink text-xs font-bold flex items-center justify-center gap-2 active:scale-98 transition-all shadow-sm"
          >
            <Sparkles className="w-4 h-4" />
            {isSyncingStarter
              ? 'Adding Starter Playlists...'
              : `Add Starter Playlists (${STARTER_PACK_SONG_COUNT} Songs)`}
          </button>
        </div>
      )}

      {/* Create Playlist Form */}
      {isCreating && (
        <div className="bg-elevated border border-paper-border rounded-2xl p-4 space-y-3 animate-fade-in shadow-md">
          <h3 className="font-serif text-xs font-bold text-ink">Create New Playlist</h3>
          <input
            type="text"
            placeholder="Playlist name (e.g. Favorites or Acoustic Set)"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            className="w-full bg-surface border border-paper-border rounded-xl px-3 py-2 text-xs text-ink placeholder-ink-subtle focus:outline-none focus:border-accent"
          />
          <input
            type="text"
            placeholder="Description (optional)"
            value={newDesc}
            onChange={(e) => setNewDesc(e.target.value)}
            className="w-full bg-surface border border-paper-border rounded-xl px-3 py-2 text-xs text-ink placeholder-ink-subtle focus:outline-none focus:border-accent"
          />
          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setIsCreating(false)}
              className="px-3 py-1.5 rounded-xl bg-inset text-ink-muted hover:text-ink text-xs"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleCreatePlaylist}
              disabled={!newName.trim()}
              className="px-3 py-1.5 rounded-xl bg-accent disabled:opacity-50 text-accent-ink font-semibold text-xs flex items-center gap-1"
            >
              <Check className="w-3.5 h-3.5" /> Save
            </button>
          </div>
        </div>
      )}

      {/* Playlists Cards */}
      {playlists.length === 0 && !isCreating ? (
        <div className="bg-surface border border-paper-border rounded-2xl p-6 text-center">
          <p className="text-xs text-ink-muted">
            No playlists yet. Tap New Playlist above to create one.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {playlists.map((pl) => (
            <div
              key={pl.id}
              className="rounded-2xl bg-surface border border-paper-border hover:border-accent-border transition-all shadow-sm flex items-stretch overflow-hidden"
            >
              <button
                type="button"
                onClick={() => handleSelectPlaylist(pl)}
                className="flex-1 min-w-0 p-4 text-left flex items-center justify-between gap-2 active:scale-[0.99] transition-transform"
              >
                <div className="min-w-0 flex-1">
                  <h4 className="font-serif font-bold text-sm text-ink break-words leading-snug">
                    {pl.name}
                  </h4>
                  {pl.description && (
                    <p className="text-xs text-ink-muted mt-1 break-words leading-relaxed">
                      {pl.description}
                    </p>
                  )}
                  <span className="inline-block text-[11px] font-semibold text-accent mt-2">
                    {pl.songIds.length} {pl.songIds.length === 1 ? 'song' : 'songs'}
                  </span>
                </div>
                <ChevronRight className="w-4 h-4 text-ink-subtle shrink-0" />
              </button>
              <div className="flex items-start p-2 shrink-0">
                <button
                  type="button"
                  onClick={() => handleDeletePlaylist(pl.id)}
                  aria-label={`Delete ${pl.name}`}
                  title="Delete playlist"
                  className="p-1.5 text-ink-subtle hover:text-rust rounded-lg hover:bg-rust-soft"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

interface AddToPlaylistModalProps {
  song: Song | null;
  onClose: () => void;
}

export const AddToPlaylistModal: React.FC<AddToPlaylistModalProps> = ({ song, onClose }) => {
  const [playlists, setPlaylists] = useState<Playlist[]>([]);

  useEffect(() => {
    db.playlists.toArray().then(setPlaylists);
  }, []);

  if (!song) return null;

  const handleToggleSongInPlaylist = async (pl: Playlist) => {
    const exists = pl.songIds.includes(song.id);
    const newIds = exists ? pl.songIds.filter(id => id !== song.id) : [...pl.songIds, song.id];
    await db.playlists.update(pl.id, { songIds: newIds, updatedAt: Date.now() });
    setPlaylists(await db.playlists.toArray());
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in">
      <div className="bg-elevated border border-paper-border rounded-3xl w-full max-w-sm p-4 space-y-4 shadow-2xl">
        <div className="flex items-center justify-between border-b border-paper-border pb-3">
          <div className="min-w-0 pr-2">
            <h3 className="font-serif font-bold text-ink text-sm">Add to Playlist</h3>
            <p className="text-xs text-ink-muted break-words mt-0.5 leading-snug">
              {song.trackName} <span className="text-ink-subtle">• {song.artistName}</span>
            </p>
          </div>
          <button onClick={onClose} className="p-1 text-ink-muted hover:text-ink shrink-0">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-2 max-h-60 overflow-y-auto">
          {playlists.map((pl) => {
            const isAdded = pl.songIds.includes(song.id);
            return (
              <button
                key={pl.id}
                onClick={() => handleToggleSongInPlaylist(pl)}
                className={`w-full text-left p-3 rounded-xl border flex items-center justify-between text-xs transition-colors ${
                  isAdded
                    ? 'bg-sage-soft border-sage-border text-sage font-semibold'
                    : 'bg-surface border-paper-border text-ink hover:bg-inset'
                }`}
              >
                <span className="break-words font-medium mr-2">{pl.name}</span>
                {isAdded && <Check className="w-4 h-4 text-sage shrink-0" />}
              </button>
            );
          })}
        </div>

        <button
          onClick={onClose}
          className="w-full py-2.5 bg-accent hover:bg-accent-hover text-accent-ink font-bold rounded-xl text-xs active:scale-98"
        >
          Done
        </button>
      </div>
    </div>
  );
};
