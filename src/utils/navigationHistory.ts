import { useEffect, useRef } from 'react';
import { NavTab } from '../components/Navigation';

export interface NavLocation {
  tab: NavTab;
  playlistId: string | null;
}

export const ROOT_LOCATION: NavLocation = {
  tab: 'library',
  playlistId: null,
};

export const MAX_HISTORY_LENGTH = 30;

declare global {
  interface Window {
    LyricVaultNav?: {
      setCanGoBack: (canGoBack: boolean) => void;
    };
    __lyricVaultHandleBack?: () => boolean;
  }
}

export function isSameLocation(a: NavLocation, b: NavLocation): boolean {
  return a.tab === b.tab && a.playlistId === b.playlistId;
}

export function isRootLocation(loc: NavLocation): boolean {
  return isSameLocation(loc, ROOT_LOCATION);
}

/**
 * Push `current` onto the history stack before navigating to `next`.
 * - Ignores no-op transitions where `current` and `next` are identical.
 * - Avoids duplicate consecutive entries at the top of the stack.
 * - Caps stack length at MAX_HISTORY_LENGTH.
 */
export function pushHistory(
  stack: NavLocation[],
  current: NavLocation,
  next: NavLocation
): NavLocation[] {
  if (isSameLocation(current, next)) {
    return stack;
  }
  const top = stack[stack.length - 1];
  if (top && isSameLocation(top, current)) {
    return stack;
  }
  const updated = [...stack, current];
  return updated.length > MAX_HISTORY_LENGTH
    ? updated.slice(updated.length - MAX_HISTORY_LENGTH)
    : updated;
}

/**
 * Pop the previous location to navigate back to.
 * - Skips any stale entries identical to `current`.
 * - If the stack becomes empty:
 *   - From a playlist detail page, falls back to the Playlists list.
 *   - From any non-root tab, falls back to ROOT_LOCATION (Index).
 *   - From ROOT_LOCATION, returns `null` so Android can exit/background the app.
 */
export function popHistory(
  stack: NavLocation[],
  current: NavLocation
): { target: NavLocation | null; nextStack: NavLocation[] } {
  const remaining = [...stack];
  while (remaining.length > 0) {
    const candidate = remaining.pop()!;
    if (!isSameLocation(candidate, current)) {
      return { target: candidate, nextStack: remaining };
    }
  }

  if (current.tab === 'playlists' && current.playlistId !== null) {
    return { target: { tab: 'playlists', playlistId: null }, nextStack: [] };
  }

  if (!isRootLocation(current)) {
    return { target: ROOT_LOCATION, nextStack: [] };
  }

  return { target: null, nextStack: [] };
}

/**
 * Pop upward from a playlist detail page to the Playlists list without pushing
 * the closed playlist detail back onto the stack (avoiding back-button loops).
 */
export function exitPlaylistDetailHistory(
  stack: NavLocation[]
): { target: NavLocation; nextStack: NavLocation[] } {
  const target: NavLocation = { tab: 'playlists', playlistId: null };
  const remaining = [...stack];
  if (remaining.length > 0 && isSameLocation(remaining[remaining.length - 1], target)) {
    remaining.pop();
  }
  return { target, nextStack: remaining };
}

/**
 * Returns true if pressing Back will stay inside the app (dismiss an overlay or navigate back).
 */
export function canNavigateBack(
  stack: NavLocation[],
  current: NavLocation,
  hasActiveOverlay: boolean
): boolean {
  if (hasActiveOverlay) return true;
  if (!isRootLocation(current)) return true;
  return stack.some((entry) => !isSameLocation(entry, current));
}

export function getLocationLabel(loc: NavLocation): string {
  switch (loc.tab) {
    case 'library':
      return 'Index';
    case 'playlists':
      return loc.playlistId ? 'Playlist' : 'Playlists';
    case 'player':
      return 'Notebook';
    case 'quotes':
      return 'Quotes';
    case 'search':
      return 'Look Up';
    case 'settings':
      return 'Settings';
    default:
      return 'Index';
  }
}

export function getPreviousBackLabel(stack: NavLocation[], current: NavLocation): string {
  const { target } = popHistory(stack, current);
  return target ? getLocationLabel(target) : 'Index';
}

// --- Lightweight LIFO overlay back-handler registry (modals, menus, inline editors) ---

interface OverlayEntry {
  id: number;
  dismiss: () => void;
}

let nextOverlayId = 1;
const overlayStack: OverlayEntry[] = [];
const overlayListeners = new Set<() => void>();

function notifyOverlayListeners(): void {
  for (const listener of overlayListeners) {
    listener();
  }
}

export function registerBackOverlay(dismiss: () => void): () => void {
  const id = nextOverlayId++;
  overlayStack.push({ id, dismiss });
  notifyOverlayListeners();

  return () => {
    const idx = overlayStack.findIndex((entry) => entry.id === id);
    if (idx !== -1) {
      overlayStack.splice(idx, 1);
      notifyOverlayListeners();
    }
  };
}

export function hasActiveBackOverlay(): boolean {
  return overlayStack.length > 0;
}

export function dismissTopBackOverlay(): boolean {
  const top = overlayStack[overlayStack.length - 1];
  if (!top) return false;
  top.dismiss();
  return true;
}

export function subscribeBackOverlays(listener: () => void): () => void {
  overlayListeners.add(listener);
  return () => {
    overlayListeners.delete(listener);
  };
}

/**
 * Hook for modals, dropdown menus, and inline forms to dismiss cleanly when the user presses Android Back.
 */
export function useBackOverlay(isOpen: boolean, onDismiss: () => void): void {
  const dismissRef = useRef(onDismiss);
  dismissRef.current = onDismiss;

  useEffect(() => {
    if (!isOpen) return;
    return registerBackOverlay(() => dismissRef.current());
  }, [isOpen]);
}

export function syncNativeBackCapability(canGoBack: boolean): void {
  try {
    window.LyricVaultNav?.setCanGoBack(canGoBack);
  } catch {
    // Ignore when running outside Android WebView
  }
}
