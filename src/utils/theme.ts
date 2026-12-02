export type ThemePreference = 'system' | 'light' | 'dark';
export type ResolvedTheme = 'light' | 'dark';

const STORAGE_KEY = 'color-scheme';
const LIGHT_THEME_COLOR = '#F5EFE6';
const DARK_THEME_COLOR = '#171412';

export function getThemePreference(): ThemePreference {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === 'light' || saved === 'dark') {
      return saved;
    }
  } catch {
    // Ignore storage access errors
  }
  return 'system';
}

export function getSystemTheme(): ResolvedTheme {
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  return 'light';
}

export function getResolvedTheme(pref: ThemePreference = getThemePreference()): ResolvedTheme {
  if (pref === 'light' || pref === 'dark') {
    return pref;
  }
  return getSystemTheme();
}

function syncNativeBars(resolved: ResolvedTheme): void {
  try {
    (window as any).LyricVaultTheme?.setLightBars?.(resolved === 'light');
  } catch {
    // Ignore when running outside Android WebView
  }
}

export function applyTheme(pref: ThemePreference): void {
  const content = pref === 'system' ? 'light dark' : pref;

  try {
    if (pref === 'system') {
      localStorage.removeItem(STORAGE_KEY);
    } else {
      localStorage.setItem(STORAGE_KEY, pref);
    }
  } catch {
    // Theme still applies to the page even if persistence fails
  }

  if (typeof document !== 'undefined') {
    const csMeta = document.querySelector('meta[name="color-scheme"]');
    if (csMeta) {
      csMeta.setAttribute('content', content);
    }

    const resolved = getResolvedTheme(pref);
    const tcMeta = document.querySelector('meta[name="theme-color"]');
    if (tcMeta) {
      tcMeta.setAttribute('content', resolved === 'dark' ? DARK_THEME_COLOR : LIGHT_THEME_COLOR);
    }
    syncNativeBars(resolved);
  }
}

export function syncThemeMeta(): void {
  if (typeof document === 'undefined') return;
  const pref = getThemePreference();
  const content = pref === 'system' ? 'light dark' : pref;
  const csMeta = document.querySelector('meta[name="color-scheme"]');
  if (csMeta) {
    csMeta.setAttribute('content', content);
  }
  const resolved = getResolvedTheme(pref);
  const tcMeta = document.querySelector('meta[name="theme-color"]');
  if (tcMeta) {
    tcMeta.setAttribute('content', resolved === 'dark' ? DARK_THEME_COLOR : LIGHT_THEME_COLOR);
  }
  syncNativeBars(resolved);
}

export function subscribeToThemeChanges(callback: () => void): () => void {
  if (typeof window === 'undefined') {
    return () => {};
  }

  const mql =
    typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-color-scheme: dark)')
      : null;

  const handleMediaChange = () => {
    syncThemeMeta();
    callback();
  };

  const handleStorage = (e: StorageEvent) => {
    if (e.key === STORAGE_KEY || e.key === null) {
      syncThemeMeta();
      callback();
    }
  };

  mql?.addEventListener('change', handleMediaChange);
  window.addEventListener('storage', handleStorage);

  return () => {
    mql?.removeEventListener('change', handleMediaChange);
    window.removeEventListener('storage', handleStorage);
  };
}
