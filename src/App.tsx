import React, { useState, useEffect, useRef } from 'react';
import { NavTab, BottomNavigation, AppHeader } from './components/Navigation';
import { SearchLyrics } from './components/SearchLyrics';
import { LibraryView } from './components/LibraryView';
import { LyricsDisplay, HighlightSnippet } from './components/LyricsDisplay';
import { QuotesView } from './components/QuotesView';
import { PlaylistsView, AddToPlaylistModal } from './components/PlaylistModal';
import { LrcEditor } from './components/LrcEditor';
import { SettingsView } from './components/SettingsView';
import { Song, Playlist } from './types/lyrics';
import { initDatabaseDefaults, getLocalSongs, db } from './services/db';
import { syncThemeMeta, subscribeToThemeChanges } from './utils/theme';
import {
  NavLocation,
  pushHistory,
  popHistory,
  exitPlaylistDetailHistory,
  canNavigateBack,
  getPreviousBackLabel,
  hasActiveBackOverlay,
  dismissTopBackOverlay,
  subscribeBackOverlays,
  syncNativeBackCapability,
} from './utils/navigationHistory';

const OPEN_TABS_STORAGE_KEY = 'lyricvault_open_song_ids_v1';
const ACTIVE_TAB_STORAGE_KEY = 'lyricvault_active_song_id_v1';

export function App() {
  const [currentTab, setCurrentTab] = useState<NavTab>('library');
  const [isOnline, setIsOnline] = useState<boolean>(navigator.onLine);
  const [openSongs, setOpenSongs] = useState<Song[]>([]);
  const [activeSong, setActiveSong] = useState<Song | null>(null);
  const [highlightedSnippet, setHighlightedSnippet] = useState<HighlightSnippet | null>(null);
  const [isHydrated, setIsHydrated] = useState<boolean>(false);
  const [editingSong, setEditingSong] = useState<Song | null>(null);
  const [isEditorOpen, setIsEditorOpen] = useState<boolean>(false);
  const [songForPlaylist, setSongForPlaylist] = useState<Song | null>(null);
  const [activePlaylist, setActivePlaylist] = useState<Playlist | null>(null);
  const [navHistory, setNavHistory] = useState<NavLocation[]>([]);
  const [overlayTick, setOverlayTick] = useState(0);
  const handleBackRef = useRef<() => boolean>(() => false);

  // Sync theme meta & initialize offline IndexedDB defaults and restore open binder tabs
  useEffect(() => {
    syncThemeMeta();
    const unsubscribeTheme = subscribeToThemeChanges(() => {});

    initDatabaseDefaults().then(async () => {
      const songs = await getLocalSongs();
      if (songs.length > 0) {
        const songById = new Map(songs.map((s) => [s.id, s]));
        let restoredOpen: Song[] = [];
        try {
          const rawIds = localStorage.getItem(OPEN_TABS_STORAGE_KEY);
          if (rawIds) {
            const parsedIds: string[] = JSON.parse(rawIds);
            if (Array.isArray(parsedIds)) {
              restoredOpen = parsedIds
                .map((id) => songById.get(id))
                .filter((s): s is Song => Boolean(s));
            }
          }
        } catch {}

        if (restoredOpen.length === 0) {
          restoredOpen = [songs[0]];
        }

        const savedActiveId = localStorage.getItem(ACTIVE_TAB_STORAGE_KEY);
        const restoredActive =
          (savedActiveId && restoredOpen.find((s) => s.id === savedActiveId)) ||
          restoredOpen[0];

        setOpenSongs(restoredOpen);
        setActiveSong(restoredActive || null);
      }
      setIsHydrated(true);
    });

    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      unsubscribeTheme();
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Persist open binder tab IDs and active song ID across app restarts
  useEffect(() => {
    if (!isHydrated) return;
    try {
      localStorage.setItem(
        OPEN_TABS_STORAGE_KEY,
        JSON.stringify(openSongs.map((s) => s.id))
      );
      if (activeSong) {
        localStorage.setItem(ACTIVE_TAB_STORAGE_KEY, activeSong.id);
      } else {
        localStorage.removeItem(ACTIVE_TAB_STORAGE_KEY);
      }
    } catch {}
  }, [openSongs, activeSong, isHydrated]);

  const currentLocation: NavLocation = {
    tab: currentTab,
    playlistId: currentTab === 'playlists' ? activePlaylist?.id ?? null : null,
  };
  const previousBackLabel = getPreviousBackLabel(navHistory, currentLocation);

  const navigateToTab = (nextTab: NavTab) => {
    const nextLoc: NavLocation = {
      tab: nextTab,
      playlistId: nextTab === 'playlists' ? activePlaylist?.id ?? null : null,
    };
    setNavHistory((prev) => pushHistory(prev, currentLocation, nextLoc));
    setCurrentTab(nextTab);
  };

  const handleActivePlaylistChange = (next: Playlist | null) => {
    if (next === null) {
      if (activePlaylist !== null) {
        setNavHistory((prev) => exitPlaylistDetailHistory(prev).nextStack);
      }
      setActivePlaylist(null);
      return;
    }
    if (activePlaylist?.id === next.id) {
      setActivePlaylist(next);
      return;
    }
    setNavHistory((prev) =>
      pushHistory(prev, currentLocation, { tab: 'playlists', playlistId: next.id })
    );
    setActivePlaylist(next);
  };

  const handleNavigateBack = (): boolean => {
    if (dismissTopBackOverlay()) return true;
    if (songForPlaylist !== null) {
      setSongForPlaylist(null);
      return true;
    }
    if (isEditorOpen) {
      setIsEditorOpen(false);
      return true;
    }

    const { target, nextStack } = popHistory(navHistory, currentLocation);
    if (!target) {
      return false;
    }

    setNavHistory(nextStack);
    if (target.tab === 'playlists' && target.playlistId) {
      if (activePlaylist?.id === target.playlistId) {
        setCurrentTab('playlists');
      } else {
        db.playlists.get(target.playlistId).then((pl) => {
          setActivePlaylist(pl ?? null);
          setCurrentTab('playlists');
        });
      }
    } else if (target.tab === 'playlists') {
      setActivePlaylist(null);
      setCurrentTab('playlists');
    } else {
      setCurrentTab(target.tab);
    }

    window.scrollTo({ top: 0, behavior: 'auto' });
    return true;
  };

  handleBackRef.current = handleNavigateBack;

  useEffect(() => {
    window.__lyricVaultHandleBack = () => handleBackRef.current();
    const unsubscribeOverlays = subscribeBackOverlays(() => {
      setOverlayTick((tick) => tick + 1);
    });
    return () => {
      delete window.__lyricVaultHandleBack;
      unsubscribeOverlays();
    };
  }, []);

  useEffect(() => {
    const hasOverlay = Boolean(songForPlaylist) || isEditorOpen || hasActiveBackOverlay();
    syncNativeBackCapability(canNavigateBack(navHistory, currentLocation, hasOverlay));
  }, [navHistory, currentTab, activePlaylist?.id, songForPlaylist, isEditorOpen, overlayTick]);

  const openOrFocusSong = (song: Song) => {
    setOpenSongs((prev) => {
      const exists = prev.some((s) => s.id === song.id);
      if (exists) {
        return prev.map((s) => (s.id === song.id ? song : s));
      }
      // Keep up to 15 open tabs
      return [...prev.slice(-14), song];
    });
    setActiveSong(song);
    navigateToTab('player');
  };

  const handleSelectSong = (song: Song) => {
    setHighlightedSnippet(null);
    openOrFocusSong(song);
  };

  const handleOpenSongAtLine = (song: Song, lineIndex: number, terms: string[]) => {
    setHighlightedSnippet({
      songId: song.id,
      lineIndex,
      terms,
    });
    openOrFocusSong(song);
  };

  const handleOpenSetlistAsTabs = (songsToOpen: Song[]) => {
    if (!songsToOpen || songsToOpen.length === 0) return;
    setHighlightedSnippet(null);
    const capped = songsToOpen.slice(0, 20);
    setOpenSongs(capped);
    setActiveSong(capped[0]);
    navigateToTab('player');
  };

  const handleUpdateSongInMemory = (updated: Song) => {
    setActiveSong((prev) => (prev && prev.id === updated.id ? updated : prev));
    setOpenSongs((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
  };

  const handleCloseOpenSong = (songId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (highlightedSnippet?.songId === songId) {
      setHighlightedSnippet(null);
    }
    setOpenSongs((prev) => {
      const remaining = prev.filter((s) => s.id !== songId);
      if (activeSong?.id === songId) {
        setActiveSong(remaining.length > 0 ? remaining[remaining.length - 1] : null);
      }
      return remaining;
    });
  };

  const handleEditSong = (song: Song) => {
    setEditingSong(song);
    setIsEditorOpen(true);
  };

  const handleCreateNewSong = () => {
    setEditingSong(null);
    setIsEditorOpen(true);
  };

  const handleSaveEditorSuccess = (savedSong: Song) => {
    setIsEditorOpen(false);
    handleSelectSong(savedSong);
  };

  const getHeaderTitle = (): string => {
    if (isEditorOpen) return 'Lyric Sheet Editor';
    switch (currentTab) {
      case 'search': return 'Look Up Lyrics';
      case 'library': return 'Oh, That Song';
      case 'quotes': return 'Quotes & Sparks';
      case 'playlists': return activePlaylist ? activePlaylist.name : 'Playlists';
      case 'player': return 'Lyric Notebook';
      case 'settings': return 'Journal Settings';
      default: return 'Oh, That Song';
    }
  };

  return (
    <div className="min-h-screen bg-paper text-ink flex flex-col">
      {/* App Header (Hidden when viewing lyric sheet for maximum space) */}
      {currentTab !== 'player' && !isEditorOpen && (
        <AppHeader
          title={getHeaderTitle()}
          isOnline={isOnline}
          onOpenSettings={() => {
            if (currentTab === 'settings') {
              handleNavigateBack();
            } else {
              navigateToTab('settings');
            }
          }}
          isSettingsActive={currentTab === 'settings'}
          onBack={
            currentTab === 'settings'
              ? () => {
                  handleNavigateBack();
                }
              : currentTab === 'playlists' && activePlaylist
                ? () => {
                    handleActivePlaylistChange(null);
                    window.scrollTo({ top: 0, behavior: 'auto' });
                  }
                : undefined
          }
          backLabel={
            currentTab === 'playlists' && activePlaylist
              ? 'Back to Playlists'
              : `Back to ${previousBackLabel}`
          }
        />
      )}

      {/* Main Content Area */}
      <main className="flex-1 overflow-x-hidden">
        {isEditorOpen ? (
          <LrcEditor
            initialSong={editingSong}
            onSaveSuccess={handleSaveEditorSuccess}
            onCancel={() => setIsEditorOpen(false)}
          />
        ) : (
          <>
            {currentTab === 'search' && (
              <SearchLyrics
                onSelectSong={handleSelectSong}
                isOnline={isOnline}
              />
            )}

            {currentTab === 'library' && (
              <LibraryView
                onSelectSong={handleSelectSong}
                onEditSong={handleEditSong}
                onCreateNew={handleCreateNewSong}
                onAddToPlaylist={(song) => setSongForPlaylist(song)}
                openSongs={openSongs}
                activeSongId={activeSong?.id}
                onCloseOpenSong={handleCloseOpenSong}
              />
            )}

            {currentTab === 'quotes' && (
              <QuotesView onOpenSongAtLine={handleOpenSongAtLine} />
            )}

            {currentTab === 'playlists' && (
              <PlaylistsView
                activePlaylist={activePlaylist}
                onActivePlaylistChange={handleActivePlaylistChange}
                onSelectSong={handleSelectSong}
                onOpenSetlistAsTabs={handleOpenSetlistAsTabs}
              />
            )}

            {currentTab === 'player' && (
              <LyricsDisplay
                song={activeSong}
                openSongs={openSongs}
                onSelectOpenSong={(song) => {
                  setHighlightedSnippet(null);
                  setActiveSong(song);
                }}
                onCloseOpenSong={handleCloseOpenSong}
                onBack={() => {
                  handleNavigateBack();
                }}
                backLabel={previousBackLabel}
                onOpenIndex={() => navigateToTab('library')}
                onEditSong={handleEditSong}
                onUpdateSong={handleUpdateSongInMemory}
                highlightSnippet={highlightedSnippet}
                onClearHighlight={() => setHighlightedSnippet(null)}
              />
            )}

            {currentTab === 'settings' && (
              <SettingsView />
            )}
          </>
        )}
      </main>

      {/* Add To Playlist Modal */}
      {songForPlaylist && (
        <AddToPlaylistModal
          song={songForPlaylist}
          onClose={() => setSongForPlaylist(null)}
        />
      )}

      {/* Bottom Navigation */}
      {!isEditorOpen && (
        <BottomNavigation
          currentTab={currentTab}
          onSelectTab={(tab) => {
            if (tab === 'playlists' && currentTab === 'playlists' && activePlaylist) {
              handleActivePlaylistChange(null);
              window.scrollTo({ top: 0, behavior: 'auto' });
              return;
            }
            navigateToTab(tab);
          }}
          isOnline={isOnline}
          hasActiveSong={Boolean(activeSong)}
          activeSongTitle={activeSong?.trackName}
          openTabsCount={openSongs.length}
        />
      )}
    </div>
  );
}

export default App;
