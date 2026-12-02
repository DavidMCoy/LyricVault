import { describe, it, expect, vi } from 'vitest';
import {
  ROOT_LOCATION,
  NavLocation,
  MAX_HISTORY_LENGTH,
  pushHistory,
  popHistory,
  exitPlaylistDetailHistory,
  canNavigateBack,
  getPreviousBackLabel,
  registerBackOverlay,
  hasActiveBackOverlay,
  dismissTopBackOverlay,
} from './navigationHistory';

describe('navigationHistory', () => {
  it('unwinds a multi-step Playlist -> Detail -> Notebook journey back to root', () => {
    const index = ROOT_LOCATION;
    const playlists: NavLocation = { tab: 'playlists', playlistId: null };
    const modernIndie: NavLocation = { tab: 'playlists', playlistId: 'pl-starter-modern' };
    const notebook: NavLocation = { tab: 'player', playlistId: null };

    let stack: NavLocation[] = [];
    stack = pushHistory(stack, index, playlists);
    stack = pushHistory(stack, playlists, modernIndie);
    stack = pushHistory(stack, modernIndie, notebook);

    expect(stack).toEqual([index, playlists, modernIndie]);
    expect(getPreviousBackLabel(stack, notebook)).toBe('Playlist');

    // Back #1: Notebook -> Modern Indie playlist detail
    const step1 = popHistory(stack, notebook);
    expect(step1.target).toEqual(modernIndie);
    expect(canNavigateBack(step1.nextStack, step1.target!, false)).toBe(true);

    // Back #2: Modern Indie -> Playlists overview
    const step2 = popHistory(step1.nextStack, step1.target!);
    expect(step2.target).toEqual(playlists);
    expect(canNavigateBack(step2.nextStack, step2.target!, false)).toBe(true);

    // Back #3: Playlists -> Index (root)
    const step3 = popHistory(step2.nextStack, step2.target!);
    expect(step3.target).toEqual(index);
    expect(step3.nextStack).toEqual([]);
    expect(canNavigateBack(step3.nextStack, step3.target!, false)).toBe(false);

    // Back #4: At root with empty history -> null (allow OS exit)
    const step4 = popHistory(step3.nextStack, step3.target!);
    expect(step4.target).toBeNull();
  });

  it('ignores no-op transitions and consecutive duplicate entries', () => {
    const playlists: NavLocation = { tab: 'playlists', playlistId: null };
    const quotes: NavLocation = { tab: 'quotes', playlistId: null };

    let stack = pushHistory([], ROOT_LOCATION, ROOT_LOCATION);
    expect(stack).toEqual([]);

    stack = pushHistory([ROOT_LOCATION], ROOT_LOCATION, playlists);
    expect(stack).toEqual([ROOT_LOCATION]);

    stack = pushHistory(stack, playlists, quotes);
    expect(stack).toEqual([ROOT_LOCATION, playlists]);
  });

  it('falls back cleanly when history is empty on a non-root screen', () => {
    const playlistDetail: NavLocation = { tab: 'playlists', playlistId: 'pl-1' };
    const fromDetail = popHistory([], playlistDetail);
    expect(fromDetail.target).toEqual({ tab: 'playlists', playlistId: null });

    const fromSearch = popHistory([], { tab: 'search', playlistId: null });
    expect(fromSearch.target).toEqual(ROOT_LOCATION);
  });

  it('exits playlist detail without creating a back-button loop', () => {
    const playlists: NavLocation = { tab: 'playlists', playlistId: null };
    const stack: NavLocation[] = [ROOT_LOCATION, playlists];

    const exited = exitPlaylistDetailHistory(stack);
    expect(exited.target).toEqual(playlists);
    expect(exited.nextStack).toEqual([ROOT_LOCATION]);

    // Next back from Playlists goes straight to Index, not back into the detail page
    const nextBack = popHistory(exited.nextStack, exited.target);
    expect(nextBack.target).toEqual(ROOT_LOCATION);
  });

  it('caps history length at MAX_HISTORY_LENGTH', () => {
    let stack: NavLocation[] = [];
    for (let i = 0; i < MAX_HISTORY_LENGTH + 15; i++) {
      const current: NavLocation = { tab: 'playlists', playlistId: `pl-${i}` };
      const next: NavLocation = { tab: 'playlists', playlistId: `pl-${i + 1}` };
      stack = pushHistory(stack, current, next);
    }
    expect(stack.length).toBe(MAX_HISTORY_LENGTH);
  });

  it('dismisses registered overlays in LIFO order and tracks active overlay state', () => {
    const firstDismiss = vi.fn();
    const secondDismiss = vi.fn();

    expect(hasActiveBackOverlay()).toBe(false);
    expect(canNavigateBack([], ROOT_LOCATION, false)).toBe(false);

    const unregisterFirst = registerBackOverlay(firstDismiss);
    const unregisterSecond = registerBackOverlay(secondDismiss);

    expect(hasActiveBackOverlay()).toBe(true);
    expect(canNavigateBack([], ROOT_LOCATION, true)).toBe(true);

    // Topmost (second) overlay is dismissed first
    expect(dismissTopBackOverlay()).toBe(true);
    expect(secondDismiss).toHaveBeenCalledTimes(1);
    expect(firstDismiss).not.toHaveBeenCalled();

    unregisterSecond();
    expect(dismissTopBackOverlay()).toBe(true);
    expect(firstDismiss).toHaveBeenCalledTimes(1);

    unregisterFirst();
    expect(hasActiveBackOverlay()).toBe(false);
    expect(dismissTopBackOverlay()).toBe(false);
  });
});
