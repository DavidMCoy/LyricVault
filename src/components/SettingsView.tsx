import React, { useState, useEffect } from 'react';
import {
  Settings,
  HardDrive,
  Download,
  Upload,
  Trash2,
  Smartphone,
  Database,
  Check,
  RefreshCw,
  Music,
  ListMusic,
  FileText,
  PieChart,
  Sparkles,
  Sun,
  Moon,
  Monitor,
  WifiOff,
} from 'lucide-react';
import {
  getStorageStats,
  db,
  importStarterClassicsData,
  STARTER_PACK_SONG_COUNT,
  deduplicateAndNormalizeDatabase,
} from '../services/db';
import { exportFullBackup, importFullBackup } from '../utils/exportImport';
import {
  ThemePreference,
  getThemePreference,
  getSystemTheme,
  applyTheme,
  subscribeToThemeChanges,
} from '../utils/theme';

export const SettingsView: React.FC = () => {
  const [stats, setStats] = useState<{
    songsCount: number;
    playlistsCount: number;
    audioCount: number;
    songsFormatted: string;
    playlistsFormatted: string;
    audioFormatted: string;
    totalFormatted: string;
    systemQuotaFormatted?: string;
    systemUsageFormatted?: string;
    percentUsed?: string;
  }>({
    songsCount: 0,
    playlistsCount: 0,
    audioCount: 0,
    songsFormatted: '0 B',
    playlistsFormatted: '0 B',
    audioFormatted: '0 B',
    totalFormatted: '0 B',
  });

  const [themePref, setThemePref] = useState<ThemePreference>(() => getThemePreference());
  const [systemTheme, setSystemTheme] = useState<'light' | 'dark'>(() => getSystemTheme());

  const [isRefreshing, setIsRefreshing] = useState(false);
  const [importStatus, setImportStatus] = useState<string | null>(null);
  const INSTALLED_VERSION = '1.9.0';
  const GITHUB_APK_URL = 'https://github.com/DavidMCoy/LyricVault/raw/main/LyricVault.apk';
  const GITHUB_PKG_URL = 'https://raw.githubusercontent.com/DavidMCoy/LyricVault/main/package.json';
  const [latestGithubVersion, setLatestGithubVersion] = useState<string | null>(null);
  const [isCheckingUpdate, setIsCheckingUpdate] = useState(false);
  const [updateCheckError, setUpdateCheckError] = useState<string | null>(null);
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    loadStats();
    if (navigator.onLine) {
      checkGithubUpdate();
    }

    const handleOnline = () => {
      setIsOnline(true);
      setUpdateCheckError(null);
    };
    const handleOffline = () => {
      setIsOnline(false);
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    const unsubscribeTheme = subscribeToThemeChanges(() => {
      setThemePref(getThemePreference());
      setSystemTheme(getSystemTheme());
    });

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      unsubscribeTheme();
    };
  }, []);

  const handleSelectTheme = (next: ThemePreference) => {
    setThemePref(next);
    applyTheme(next);
  };

  const checkGithubUpdate = async () => {
    if (!navigator.onLine) {
      setIsOnline(false);
      setUpdateCheckError('Offline — activate Wi-Fi or mobile data to check for updates.');
      return;
    }

    setIsCheckingUpdate(true);
    setUpdateCheckError(null);
    try {
      const res = await fetch(`${GITHUB_PKG_URL}?t=${Date.now()}`, { cache: 'no-store' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const pkg = await res.json();
      if (pkg && pkg.version) {
        setLatestGithubVersion(String(pkg.version));
      }
    } catch {
      setUpdateCheckError('Could not reach GitHub (check internet connection).');
    } finally {
      setIsCheckingUpdate(false);
    }
  };

  const loadStats = async () => {
    setIsRefreshing(true);
    try {
      const s = await getStorageStats();
      setStats(s);
    } catch (e) {
      console.error('Failed to load storage stats', e);
    } finally {
      setTimeout(() => setIsRefreshing(false), 300);
    }
  };

  const handleExportBackup = async () => {
    await exportFullBackup();
  };

  const handleImportBackup = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      setImportStatus('Restoring...');
      const res = await importFullBackup(file);
      setImportStatus(`Restored ${res.songsAdded} songs & ${res.playlistsAdded} playlists!`);
      await loadStats();
      setTimeout(() => setImportStatus(null), 4000);
    } catch (err: any) {
      alert('Failed to import backup: ' + err.message);
      setImportStatus(null);
    }
  };

  const handleClearAllData = async () => {
    if (
      window.confirm(
        'Are you sure you want to clear all offline songs and local cache? This cannot be undone.'
      )
    ) {
      await db.songs.clear();
      await db.playlists.clear();
      await db.audioCache.clear();
      await db.searchHistory.clear();
      await loadStats();
      alert('Local database wiped clean.');
    }
  };

  const themeOptions: {
    id: ThemePreference;
    label: string;
    sublabel: string;
    icon: React.ReactNode;
  }[] = [
    {
      id: 'system',
      label: 'System',
      sublabel: `Currently ${systemTheme === 'dark' ? 'Dark' : 'Light'}`,
      icon: <Monitor className="w-4 h-4" />,
    },
    {
      id: 'light',
      label: 'Light Paper',
      sublabel: 'Warm cream',
      icon: <Sun className="w-4 h-4" />,
    },
    {
      id: 'dark',
      label: 'Dark Journal',
      sublabel: 'Warm leather',
      icon: <Moon className="w-4 h-4" />,
    },
  ];

  return (
    <div className="p-4 max-w-2xl mx-auto space-y-6 pb-36 animate-fade-in">
      {/* Header */}
      <div>
        <h2 className="font-serif text-base font-bold text-ink flex items-center gap-2">
          <Settings className="w-5 h-5 text-accent" />
          Journal Appearance & Storage
        </h2>
        <p className="text-xs text-ink-muted mt-0.5 leading-relaxed">
          Choose your paper theme, inspect local phone storage, back up your library, and check for app updates.
        </p>
      </div>

      {/* Journal Appearance (3-State Light / Dark / System Theme Selector) */}
      <div className="bg-surface border border-paper-border rounded-3xl p-5 space-y-3.5 shadow-sm">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-bold text-ink flex items-center gap-2 uppercase tracking-wider">
            <Sun className="w-4 h-4 text-accent" />
            Journal Theme
          </h3>
          <span className="text-[11px] text-ink-muted font-medium">
            {themePref === 'system'
              ? `Following phone (${systemTheme})`
              : themePref === 'light'
              ? 'Warm Cream Paper'
              : 'Evening Leather'}
          </span>
        </div>

        <div className="grid grid-cols-3 gap-2">
          {themeOptions.map((opt) => {
            const isSelected = themePref === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => handleSelectTheme(opt.id)}
                className={`p-3 rounded-2xl border text-left transition-all active:scale-95 flex flex-col gap-1.5 ${
                  isSelected
                    ? 'bg-accent text-accent-ink border-accent shadow-sm'
                    : 'bg-elevated hover:bg-inset border-paper-border text-ink'
                }`}
              >
                <div className={isSelected ? 'text-accent-ink' : 'text-accent'}>
                  {opt.icon}
                </div>
                <div>
                  <div className="text-xs font-bold leading-tight">{opt.label}</div>
                  <div
                    className={`text-[10px] mt-0.5 ${
                      isSelected ? 'text-accent-ink/85' : 'text-ink-muted'
                    }`}
                  >
                    {opt.sublabel}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Storage Capacity Guide */}
      <div className="bg-surface border border-paper-border rounded-2xl p-4 space-y-2 text-xs text-ink-muted shadow-sm">
        <h4 className="font-serif font-bold text-accent text-xs flex items-center gap-1.5">
          <span>How Many Songs Can Your Phone Store?</span>
        </h4>
        <p className="text-ink-muted leading-relaxed">
          Lyrics take up very little space — an average song file is only 2 to 4 Kilobytes (KB).
        </p>
        <div className="bg-inset border border-paper-border rounded-xl p-2.5 space-y-1 text-[11px]">
          <p className="text-ink-muted">
            • Storing <strong className="text-ink font-semibold">1,000 full songs</strong> takes only about{' '}
            <strong className="text-accent">~3 MB</strong> of phone storage.
          </p>
          <p className="text-ink-muted">
            • Storing <strong className="text-ink font-semibold">10,000 full songs</strong> takes only about{' '}
            <strong className="text-accent">~30 MB</strong>.
          </p>
        </div>
      </div>

      {/* Storage Space Consumption Card */}
      <div className="bg-surface border border-paper-border rounded-3xl p-5 space-y-4 shadow-sm">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-bold text-ink flex items-center gap-2 uppercase tracking-wider">
            <HardDrive className="w-4 h-4 text-accent" />
            Local Database Storage Breakdown
          </h3>
          <button
            onClick={loadStats}
            disabled={isRefreshing}
            className="text-ink-muted hover:text-accent p-1 rounded-lg hover:bg-inset transition-colors"
            title="Recalculate storage"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin text-accent' : ''}`} />
          </button>
        </div>

        {/* Total Storage Banner */}
        <div className="bg-elevated border border-paper-border rounded-2xl p-4 flex items-center justify-between">
          <div>
            <p className="text-[11px] text-ink-muted font-medium">Total Database Size on Phone</p>
            <p className="font-serif text-2xl font-extrabold text-accent mt-0.5">{stats.totalFormatted}</p>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-accent-soft border border-accent-border flex items-center justify-center">
            <PieChart className="w-6 h-6 text-accent" />
          </div>
        </div>

        {/* Detailed Table of Storage Items */}
        <div className="space-y-2 text-xs">
          {/* Lyrics Table */}
          <div className="bg-elevated border border-paper-border rounded-xl p-3 flex items-center justify-between">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-7 h-7 rounded-lg bg-accent-soft text-accent flex items-center justify-center shrink-0">
                <FileText className="w-3.5 h-3.5" />
              </div>
              <div>
                <p className="font-semibold text-ink">Lyrics & Metadata</p>
                <p className="text-[10px] text-ink-muted">{stats.songsCount} songs saved offline</p>
              </div>
            </div>
            <span className="font-mono text-ink font-bold text-xs">{stats.songsFormatted}</span>
          </div>

          {/* Setlists Table */}
          <div className="bg-elevated border border-paper-border rounded-xl p-3 flex items-center justify-between">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-7 h-7 rounded-lg bg-sage-soft text-sage flex items-center justify-center shrink-0">
                <ListMusic className="w-3.5 h-3.5" />
              </div>
              <div>
                <p className="font-semibold text-ink">Setlists & Playlists</p>
                <p className="text-[10px] text-ink-muted">{stats.playlistsCount} playlists</p>
              </div>
            </div>
            <span className="font-mono text-ink font-bold text-xs">{stats.playlistsFormatted}</span>
          </div>

          {/* Audio Blobs Table */}
          <div className="bg-elevated border border-paper-border rounded-xl p-3 flex items-center justify-between">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-7 h-7 rounded-lg bg-inset text-ink-muted flex items-center justify-center shrink-0">
                <Music className="w-3.5 h-3.5" />
              </div>
              <div>
                <p className="font-semibold text-ink">Linked Audio Files</p>
                <p className="text-[10px] text-ink-muted">{stats.audioCount} audio files cached</p>
              </div>
            </div>
            <span className="font-mono text-ink font-bold text-xs">{stats.audioFormatted}</span>
          </div>
        </div>

        {/* System Device Storage Quota */}
        {stats.systemQuotaFormatted && (
          <div className="bg-inset border border-paper-border rounded-xl p-3 space-y-1.5 text-[11px] text-ink-muted">
            <div className="flex items-center justify-between">
              <span>Device Storage Allotted:</span>
              <span className="font-mono text-ink font-semibold">{stats.systemQuotaFormatted}</span>
            </div>
            <div className="flex items-center justify-between">
              <span>App Storage In Use:</span>
              <span className="font-mono text-accent font-semibold">{stats.systemUsageFormatted}</span>
            </div>
          </div>
        )}
      </div>

      {/* Backup & Restore Card */}
      <div className="bg-surface border border-paper-border rounded-3xl p-5 space-y-3.5 shadow-sm">
        <h3 className="text-xs font-bold text-ink flex items-center gap-2 uppercase tracking-wider">
          <Database className="w-4 h-4 text-accent" />
          Data Backup & Transfer
        </h3>

        <p className="text-xs text-ink-muted leading-relaxed">
          Export your entire offline library, notes, and setlists into a single JSON file to back up or move to another phone.
        </p>

        <button
          onClick={async () => {
            setImportStatus('Importing Starter Songbook...');
            const count = await importStarterClassicsData();
            await loadStats();
            setImportStatus(`Successfully synced ${count} copyright-free starter songs!`);
            setTimeout(() => setImportStatus(null), 4000);
          }}
          className="w-full py-2.5 px-3 rounded-xl bg-sage-soft hover:opacity-90 border border-sage-border text-xs font-bold text-sage flex items-center justify-center gap-2 transition-opacity active:scale-98 shadow-sm"
        >
          <Sparkles className="w-4 h-4" />
          Sync Starter Songbook ({STARTER_PACK_SONG_COUNT} Songs)
        </button>

        <button
          onClick={async () => {
            setImportStatus('Normalizing artist names & sort tags...');
            const res = await deduplicateAndNormalizeDatabase();
            await loadStats();
            setImportStatus(
              `Cleaned library: ${res.normalizedCount} sort tags updated, ${res.duplicatesMerged} duplicate songs merged!`
            );
            setTimeout(() => setImportStatus(null), 5000);
          }}
          className="w-full py-2.5 px-3 rounded-xl bg-accent-soft hover:opacity-90 border border-accent-border text-xs font-bold text-accent flex items-center justify-center gap-2 transition-opacity active:scale-98 shadow-sm"
        >
          <RefreshCw className="w-4 h-4" />
          Deduplicate Bands & Update Sort Tags ("The" Filing)
        </button>

        <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
          <button
            onClick={handleExportBackup}
            className="flex-1 py-2.5 px-3 rounded-xl bg-elevated hover:bg-inset border border-paper-border text-xs font-semibold text-ink flex items-center justify-center gap-2 transition-colors active:scale-98"
          >
            <Download className="w-4 h-4 text-accent" />
            Export Full Backup (.JSON)
          </button>

          <label className="cursor-pointer flex-1 py-2.5 px-3 rounded-xl bg-elevated hover:bg-inset border border-paper-border text-xs font-semibold text-ink flex items-center justify-center gap-2 transition-colors active:scale-98">
            <Upload className="w-4 h-4 text-sage" />
            Restore Backup
            <input
              type="file"
              accept=".json"
              onChange={handleImportBackup}
              className="hidden"
            />
          </label>
        </div>

        {importStatus && (
          <p className="text-xs text-sage font-semibold flex items-center gap-1.5 pt-1">
            <Check className="w-3.5 h-3.5" />
            {importStatus}
          </p>
        )}
      </div>

      {/* Android Standalone App Update & Installation Card (GitHub Cloud) */}
      <div className="bg-surface border border-accent-border rounded-3xl p-5 space-y-3.5 shadow-sm">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-accent font-bold text-sm">
            <Smartphone className="w-4 h-4" />
            <span>App Updates (GitHub Cloud)</span>
          </div>
          <button
            onClick={checkGithubUpdate}
            disabled={isCheckingUpdate || !isOnline}
            className="px-2.5 py-1 rounded-lg bg-elevated hover:bg-inset disabled:opacity-50 disabled:cursor-not-allowed border border-paper-border text-[11px] font-semibold text-ink flex items-center gap-1.5 active:scale-95 transition-all"
          >
            {!isOnline ? (
              <>
                <WifiOff className="w-3 h-3 text-ink-muted" />
                <span>Offline</span>
              </>
            ) : (
              <>
                <RefreshCw className={`w-3 h-3 text-accent ${isCheckingUpdate ? 'animate-spin' : ''}`} />
                <span>{isCheckingUpdate ? 'Checking...' : 'Check for Updates'}</span>
              </>
            )}
          </button>
        </div>

        {/* Version Comparison Banner */}
        <div className="bg-elevated border border-paper-border rounded-2xl p-3 flex items-center justify-between text-xs">
          <div className="space-y-0.5">
            <p className="text-ink-muted">
              Installed Version: <strong className="text-ink font-mono">v{INSTALLED_VERSION}</strong>
            </p>
            <p className="text-ink-muted">
              Latest on GitHub:{' '}
              <strong className="text-accent font-mono">
                {latestGithubVersion
                  ? `v${latestGithubVersion}`
                  : isCheckingUpdate
                  ? 'Checking...'
                  : !isOnline
                  ? 'Offline'
                  : '—'}
              </strong>
            </p>
          </div>
          <div>
            {!isOnline ? (
              <span className="px-2.5 py-1 rounded-full bg-inset border border-paper-border text-ink-muted font-bold text-[10px] flex items-center gap-1">
                <WifiOff className="w-3 h-3" /> Offline
              </span>
            ) : latestGithubVersion && latestGithubVersion !== INSTALLED_VERSION ? (
              <span className="px-2.5 py-1 rounded-full bg-accent text-accent-ink font-extrabold text-[10px] uppercase tracking-wider">
                Update Available
              </span>
            ) : latestGithubVersion === INSTALLED_VERSION ? (
              <span className="px-2.5 py-1 rounded-full bg-sage-soft border border-sage-border text-sage font-bold text-[10px] flex items-center gap-1">
                <Check className="w-3 h-3" /> Up to Date
              </span>
            ) : null}
          </div>
        </div>

        {!isOnline ? (
          <p className="text-[11px] text-ink-muted flex items-center gap-1.5">
            <WifiOff className="w-3.5 h-3.5 text-accent shrink-0" />
            <span>No internet connection. Activate Wi-Fi or mobile data to check for or download updates.</span>
          </p>
        ) : updateCheckError ? (
          <p className="text-[11px] text-accent">{updateCheckError}</p>
        ) : null}

        <p className="text-xs text-ink-muted leading-relaxed">
          Download the latest standalone <strong className="text-ink">LyricVault.apk</strong> directly from your GitHub repository from anywhere — no home network or PC server required:
        </p>

        {isOnline ? (
          <a
            href={GITHUB_APK_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full py-3 px-4 rounded-xl bg-accent hover:bg-accent-hover text-accent-ink font-extrabold text-xs flex items-center justify-center gap-2 transition-all active:scale-95 shadow-sm"
          >
            <Download className="w-4 h-4 stroke-[2.5]" />
            Download Latest APK from GitHub
          </a>
        ) : (
          <div className="w-full py-3 px-4 rounded-xl bg-inset border border-paper-border text-ink-muted font-bold text-xs flex items-center justify-center gap-2 opacity-75">
            <WifiOff className="w-4 h-4" />
            <span>Connect to Internet to Download APK</span>
          </div>
        )}

        <div className="bg-inset border border-paper-border rounded-xl p-3 text-[11px] text-ink-muted space-y-1.5">
          <p className="font-semibold text-ink">How to Update in Place (Keeps Your Database):</p>
          <ol className="list-decimal list-inside space-y-1">
            <li>Tap <strong className="text-accent">"Download Latest APK from GitHub"</strong> above.</li>
            <li>Tap the downloaded <strong className="text-ink">LyricVault.apk</strong> in your notifications or Downloads.</li>
            <li>Tap <strong className="text-sage">"Update"</strong> — Android updates the app while preserving all of your saved songs and setlists!</li>
          </ol>
        </div>
      </div>

      {/* Database Reset Danger Zone */}
      <div className="bg-surface border border-rust-border rounded-3xl p-5 space-y-2">
        <h3 className="text-xs font-bold text-rust flex items-center gap-2 uppercase tracking-wider">
          <Trash2 className="w-4 h-4" />
          Danger Zone
        </h3>
        <p className="text-xs text-ink-muted leading-relaxed">
          Delete all stored lyrics, playlists, and cached audio files from this phone's database.
        </p>
        <button
          onClick={handleClearAllData}
          className="mt-2 py-2 px-3.5 rounded-xl bg-rust-soft hover:opacity-90 border border-rust-border text-rust text-xs font-semibold flex items-center gap-1.5 active:scale-95"
        >
          <Trash2 className="w-3.5 h-3.5" />
          Clear All Local Database
        </button>
      </div>
    </div>
  );
};
