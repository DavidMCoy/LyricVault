import React from 'react';
import {
  Search,
  BookMarked,
  BookOpen,
  Settings,
  Wifi,
  WifiOff,
  Quote,
  ArrowLeft,
  ListMusic,
} from 'lucide-react';

export type NavTab = 'search' | 'library' | 'playlists' | 'player' | 'quotes' | 'settings';

interface NavigationProps {
  currentTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  isOnline: boolean;
  hasActiveSong: boolean;
  activeSongTitle?: string;
  openTabsCount?: number;
}

export const BottomNavigation: React.FC<NavigationProps> = ({
  currentTab,
  onSelectTab,
  openTabsCount = 0,
}) => {
  const tabs: { id: NavTab; label: string; icon: React.ReactNode }[] = [
    { id: 'library', label: 'Index', icon: <BookMarked className="w-5 h-5" /> },
    { id: 'playlists', label: 'Playlist', icon: <ListMusic className="w-5 h-5" /> },
    { id: 'player', label: 'Notebook', icon: <BookOpen className="w-5 h-5" /> },
    { id: 'quotes', label: 'Quotes', icon: <Quote className="w-5 h-5" /> },
    { id: 'search', label: 'Look Up', icon: <Search className="w-5 h-5" /> },
  ];

  return (
    <nav className="fixed bottom-0 left-0 right-0 z-40 bg-surface/95 backdrop-blur-md border-t border-paper-border pb-safe-nav shadow-sm">
      <div className="max-w-md mx-auto flex items-center justify-around px-1.5 pt-2 pb-1">
        {tabs.map((tab) => {
          const isActive = currentTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => onSelectTab(tab.id)}
              className={`relative flex flex-col items-center justify-center flex-1 py-1.5 px-1 rounded-xl transition-all duration-200 active:scale-95 ${
                isActive
                  ? 'text-accent font-bold'
                  : 'text-ink-muted hover:text-ink'
              }`}
            >
              <div className="relative">
                {tab.icon}
                {tab.id === 'player' && openTabsCount > 0 && (
                  <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 bg-accent text-accent-ink text-[10px] font-extrabold rounded-full flex items-center justify-center shadow-sm">
                    {openTabsCount}
                  </span>
                )}
              </div>
              <span className="text-[11px] mt-1 tracking-tight whitespace-nowrap">{tab.label}</span>
              {isActive && (
                <div className="w-6 h-1 bg-accent rounded-full mt-0.5 animate-fade-in" />
              )}
            </button>
          );
        })}
      </div>
    </nav>
  );
};

interface HeaderProps {
  title: string;
  isOnline: boolean;
  onOpenSettings?: () => void;
  isSettingsActive?: boolean;
  onBack?: () => void;
  backLabel?: string;
  rightAction?: React.ReactNode;
}

export const AppHeader: React.FC<HeaderProps> = ({
  title,
  isOnline,
  onOpenSettings,
  isSettingsActive = false,
  onBack,
  backLabel = 'Back',
  rightAction,
}) => {
  return (
    <header className="sticky top-0 z-30 bg-surface/95 backdrop-blur-md border-b border-paper-border px-4 pb-3 pt-safe-status flex items-center justify-between shadow-sm">
      <div className="flex items-center gap-2.5 min-w-0">
        {onBack ? (
          <button
            onClick={onBack}
            aria-label={backLabel}
            className="w-8 h-8 rounded-xl bg-inset hover:bg-accent-soft border border-paper-border flex items-center justify-center text-ink transition-colors active:scale-95 shrink-0"
          >
            <ArrowLeft className="w-4 h-4 text-accent" />
          </button>
        ) : (
          <div className="w-8 h-8 rounded-xl bg-accent flex items-center justify-center shadow-sm shrink-0">
            <BookOpen className="w-4 h-4 text-accent-ink stroke-[2.2]" />
          </div>
        )}

        <div className="min-w-0">
          <h1 className="font-serif text-lg font-bold text-ink leading-none truncate">
            {title}
          </h1>
          <div className="flex items-center gap-1.5 mt-1">
            {isOnline ? (
              <span className="flex items-center gap-1 text-[10px] text-sage font-medium">
                <Wifi className="w-2.5 h-2.5" /> Online (Lyric Lookup Ready)
              </span>
            ) : (
              <span className="flex items-center gap-1 text-[10px] text-accent font-medium">
                <WifiOff className="w-2.5 h-2.5" /> Offline Lyric Journal
              </span>
            )}
          </div>
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {rightAction}
        {onOpenSettings && (
          <button
            onClick={onOpenSettings}
            aria-label="Settings"
            title="Settings & Appearance"
            className={`w-9 h-9 rounded-xl border flex items-center justify-center transition-all active:scale-95 ${
              isSettingsActive
                ? 'bg-accent text-accent-ink border-accent shadow-sm'
                : 'bg-inset hover:bg-accent-soft text-ink-muted hover:text-ink border-paper-border'
            }`}
          >
            <Settings className="w-4 h-4" />
          </button>
        )}
      </div>
    </header>
  );
};
