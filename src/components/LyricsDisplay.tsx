import React, { useState, useEffect, useRef } from 'react';
import {
  Play,
  Pause,
  ArrowLeft,
  Sun,
  Moon,
  Star,
  Edit3,
  X,
  Plus,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  StickyNote,
  Check,
  Quote,
} from 'lucide-react';
import { Song, FontSizeOption } from '../types/lyrics';
import { parseLRC } from '../utils/lrcParser';
import { wakeLock } from '../utils/wakeLock';
import { toggleFavorite, updateSongScrollSpeed, updateSongNotes } from '../services/db';
import { SECTION_MARKER_REGEX } from '../utils/quoteSearch';
import { useBackOverlay } from '../utils/navigationHistory';

export interface HighlightSnippet {
  songId: string;
  lineIndex: number;
  terms: string[];
}

interface LyricsDisplayProps {
  song: Song | null;
  openSongs?: Song[];
  onSelectOpenSong?: (song: Song) => void;
  onCloseOpenSong?: (songId: string, e: React.MouseEvent) => void;
  onBack: () => void;
  backLabel?: string;
  onOpenIndex?: () => void;
  onEditSong?: (song: Song) => void;
  onUpdateSong?: (song: Song) => void;
  highlightSnippet?: HighlightSnippet | null;
  onClearHighlight?: () => void;
}

const FONT_SIZE_STORAGE_KEY = 'lyricvault_font_size_v1';
const WAKE_LOCK_STORAGE_KEY = 'lyricvault_wake_lock_v1';
const VALID_FONT_SIZES: FontSizeOption[] = ['sm', 'base', 'lg', 'xl', '2xl', '3xl'];

const TAB_ACCENTS = [
  'border-t-[#9A5B2F]',
  'border-t-[#4E6E58]',
  'border-t-[#5B6F82]',
  'border-t-[#A3473C]',
  'border-t-[#7A627E]',
];

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function renderMatchedTerms(text: string, terms: string[]): React.ReactNode {
  const cleanTerms = terms.map((t) => t.trim()).filter((t) => t.length >= 2);
  if (cleanTerms.length === 0) return text;
  const pattern = new RegExp(`(${cleanTerms.map(escapeRegExp).join('|')})`, 'gi');
  const parts = text.split(pattern);
  return parts.map((part, idx) => {
    const isHit = cleanTerms.some((t) => t.toLowerCase() === part.toLowerCase());
    return isHit ? (
      <mark key={idx} className="bg-highlight text-ink px-0.5 rounded font-semibold">
        {part}
      </mark>
    ) : (
      <React.Fragment key={idx}>{part}</React.Fragment>
    );
  });
}

export const LyricsDisplay: React.FC<LyricsDisplayProps> = ({
  song,
  openSongs = [],
  onSelectOpenSong,
  onCloseOpenSong,
  onBack,
  backLabel = 'Index',
  onOpenIndex,
  onEditSong,
  onUpdateSong,
  highlightSnippet,
  onClearHighlight,
}) => {
  if (!song) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[65vh] p-6 pt-safe-status pb-36 text-center text-ink-muted">
        <div className="w-12 h-12 rounded-2xl bg-surface border border-paper-border flex items-center justify-center mb-3 text-accent shadow-sm">
          <BookOpen className="w-6 h-6" />
        </div>
        <p className="font-serif text-base font-bold text-ink">No Lyric Sheet Open</p>
        <p className="text-xs text-ink-muted mt-1 max-w-xs">
          Select any song from your Notebook Index or Playlists to open its lyric sheet.
        </p>
        <button
          onClick={onBack}
          className="mt-4 px-4 py-2 bg-accent hover:bg-accent-hover text-accent-ink rounded-xl text-xs font-bold shadow-sm transition-colors"
        >
          Open Notebook Index
        </button>
      </div>
    );
  }

  const [currentSong, setCurrentSong] = useState<Song>(song);
  const [fontSize, setFontSize] = useState<FontSizeOption>(() => {
    try {
      const saved = localStorage.getItem(FONT_SIZE_STORAGE_KEY) as FontSizeOption | null;
      if (saved && VALID_FONT_SIZES.includes(saved)) return saved;
    } catch {}
    return 'lg';
  });
  const [isWakeLockActive, setIsWakeLockActive] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(WAKE_LOCK_STORAGE_KEY);
      if (saved !== null) return saved === 'true';
    } catch {}
    return true;
  });
  const [teleprompterSpeed, setTeleprompterSpeed] = useState<number>(song.scrollSpeed || 1);
  const [isAutoScrolling, setIsAutoScrolling] = useState<boolean>(false);
  const [isEditingNote, setIsEditingNote] = useState<boolean>(false);
  const [noteDraft, setNoteDraft] = useState<string>(song.notes || '');
  useBackOverlay(isEditingNote, () => setIsEditingNote(false));

  const containerRef = useRef<HTMLDivElement | null>(null);
  const highlightedLineRef = useRef<HTMLDivElement | null>(null);
  const scrollIntervalRef = useRef<any>(null);

  const isHighlightActive =
    Boolean(highlightSnippet) && highlightSnippet?.songId === currentSong.id;

  // Sync when song prop changes or quote snippet jumps to a line
  useEffect(() => {
    setCurrentSong(song);
    setTeleprompterSpeed(song.scrollSpeed || 1);
    setNoteDraft(song.notes || '');
    setIsEditingNote(false);
    setIsAutoScrolling(false);

    if (highlightSnippet && highlightSnippet.songId === song.id) {
      const timer = setTimeout(() => {
        highlightedLineRef.current?.scrollIntoView({
          behavior: 'smooth',
          block: 'center',
        });
      }, 120);
      return () => clearTimeout(timer);
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, [song, highlightSnippet]);

  // Persist font size choice across restarts
  const handleChangeFontSize = (nextSize: FontSizeOption) => {
    setFontSize(nextSize);
    try {
      localStorage.setItem(FONT_SIZE_STORAGE_KEY, nextSize);
    } catch {}
  };

  // Persist wake lock toggle across restarts
  const handleToggleWakeLock = () => {
    const next = !isWakeLockActive;
    setIsWakeLockActive(next);
    try {
      localStorage.setItem(WAKE_LOCK_STORAGE_KEY, String(next));
    } catch {}
  };

  // Save per-song scroll speed to IndexedDB
  const handleSelectScrollSpeed = async (speedValue: number) => {
    setTeleprompterSpeed(speedValue);
    const updated: Song = { ...currentSong, scrollSpeed: speedValue };
    setCurrentSong(updated);
    onUpdateSong?.(updated);
    await updateSongScrollSpeed(currentSong.id, speedValue);
  };

  // Save inline performance note to IndexedDB
  const handleSaveInlineNote = async () => {
    const cleaned = noteDraft.trim();
    const updated: Song = { ...currentSong, notes: cleaned };
    setCurrentSong(updated);
    setIsEditingNote(false);
    onUpdateSong?.(updated);
    await updateSongNotes(currentSong.id, cleaned);
  };

  // Screen Wake Lock
  useEffect(() => {
    if (isWakeLockActive) {
      wakeLock.request();
    } else {
      wakeLock.release();
    }
    return () => {
      wakeLock.release();
    };
  }, [isWakeLockActive]);

  // Hands-free Auto-Scroll (uses fractional pixel accumulator so 0.5x and 0.75x scroll smoothly)
  useEffect(() => {
    if (isAutoScrolling) {
      let pixelRemainder = 0;
      scrollIntervalRef.current = setInterval(() => {
        pixelRemainder += teleprompterSpeed;
        const wholePixels = Math.floor(pixelRemainder);
        if (wholePixels >= 1) {
          window.scrollBy({ top: wholePixels, behavior: 'auto' });
          pixelRemainder -= wholePixels;
        }
      }, 35);
    } else {
      if (scrollIntervalRef.current) {
        clearInterval(scrollIntervalRef.current);
      }
    }
    return () => {
      if (scrollIntervalRef.current) clearInterval(scrollIntervalRef.current);
    };
  }, [isAutoScrolling, teleprompterSpeed]);

  const handleToggleFav = async () => {
    const newFav = await toggleFavorite(currentSong.id);
    const updated = { ...currentSong, isFavorite: newFav };
    setCurrentSong(updated);
    onUpdateSong?.(updated);
  };

  // Current tab index for Previous / Next navigation at the bottom of the sheet
  const currentTabIndex = openSongs.findIndex((s) => s.id === currentSong.id);
  const prevOpenSong = currentTabIndex > 0 ? openSongs[currentTabIndex - 1] : null;
  const nextOpenSong =
    currentTabIndex >= 0 && currentTabIndex < openSongs.length - 1
      ? openSongs[currentTabIndex + 1]
      : null;

  // Extract clean plain text lyrics
  const cleanLyrics = React.useMemo(() => {
    if (currentSong.plainLyrics && currentSong.plainLyrics.trim().length > 0) {
      return currentSong.plainLyrics.trim();
    }
    if (currentSong.syncedLyrics && currentSong.syncedLyrics.trim().length > 0) {
      const parsed = parseLRC(currentSong.syncedLyrics);
      return parsed.plainText || currentSong.syncedLyrics;
    }
    return 'No lyrics available for this song.';
  }, [currentSong]);

  const fontSizes: Record<FontSizeOption, string> = {
    sm: 'text-sm leading-8',
    base: 'text-base leading-8',
    lg: 'text-lg leading-8',
    xl: 'text-xl leading-9',
    '2xl': 'text-2xl leading-10',
    '3xl': 'text-3xl leading-[3rem]',
  };

  return (
    <div className="flex flex-col min-h-[90vh] pb-40 animate-fade-in">
      {/* Top Sticky Notebook Bar: Open Song Tabs + Reader Controls */}
      <div className="sticky top-0 z-30 bg-surface/95 backdrop-blur-md border-b border-paper-border shadow-sm pt-safe-status">
        {/* Binder Tabs Bar for Open Songs */}
        <div className="flex items-center gap-1.5 px-2.5 pt-2.5 overflow-x-auto bg-paper border-b border-paper-border">
          <button
            onClick={onBack}
            className="flex items-center gap-1.5 px-4 py-2.5 rounded-t-2xl bg-surface hover:bg-elevated text-ink text-sm font-bold border-t border-x border-paper-border shrink-0 active:scale-95 transition-transform"
            title={`Back to ${backLabel}`}
          >
            <ArrowLeft className="w-5 h-5 text-accent" />
            <span>{backLabel}</span>
          </button>

          {openSongs.map((tabSong, idx) => {
            const isActive = tabSong.id === currentSong.id;
            const accent = TAB_ACCENTS[idx % TAB_ACCENTS.length];
            return (
              <div
                key={tabSong.id}
                onClick={() => onSelectOpenSong && onSelectOpenSong(tabSong)}
                className={`group flex items-center gap-3 pl-4 pr-2.5 py-2.5 rounded-t-2xl border-t-[3px] border-x cursor-pointer shrink-0 max-w-[260px] transition-all ${accent} ${
                  isActive
                    ? 'bg-surface border-x-paper-border text-ink font-bold shadow-sm -mb-px pb-3'
                    : 'bg-inset/70 border-x-paper-border/70 text-ink-muted hover:text-ink hover:bg-surface/70'
                }`}
              >
                <span className="text-sm leading-tight truncate">{tabSong.trackName}</span>
                {onCloseOpenSong && (
                  <button
                    onClick={(e) => onCloseOpenSong(tabSong.id, e)}
                    className="p-1.5 rounded-lg bg-inset hover:bg-rust-soft text-ink-muted hover:text-rust active:scale-90 transition-all shrink-0"
                    title="Close tab"
                  >
                    <X className="w-4 h-4 stroke-[2.5]" />
                  </button>
                )}
              </div>
            );
          })}

          <button
            onClick={onOpenIndex || onBack}
            className="p-2.5 rounded-xl text-ink-muted hover:text-accent hover:bg-surface shrink-0 ml-0.5 active:scale-95"
            title="Open another song from Index"
          >
            <Plus className="w-5 h-5" />
          </button>
        </div>

        {/* Notebook Sheet Toolbar: Font Size, Auto-Scroll, Favorite, Edit, Awake */}
        <div className="px-3 py-2 bg-surface flex items-center justify-between gap-2 flex-wrap">
          {/* Font Size Controls */}
          <div className="flex items-center gap-1">
            <button
              onClick={() => {
                const currIdx = VALID_FONT_SIZES.indexOf(fontSize);
                if (currIdx > 0) handleChangeFontSize(VALID_FONT_SIZES[currIdx - 1]);
              }}
              className="px-2.5 h-7 rounded-lg bg-inset hover:bg-accent-soft border border-paper-border text-ink font-bold text-xs flex items-center justify-center active:scale-95"
              title="Decrease Font Size"
            >
              A-
            </button>
            <button
              onClick={() => {
                const currIdx = VALID_FONT_SIZES.indexOf(fontSize);
                if (currIdx < VALID_FONT_SIZES.length - 1) handleChangeFontSize(VALID_FONT_SIZES[currIdx + 1]);
              }}
              className="px-2.5 h-7 rounded-lg bg-inset hover:bg-accent-soft border border-paper-border text-ink font-bold text-xs flex items-center justify-center active:scale-95"
              title="Increase Font Size"
            >
              A+
            </button>
          </div>

          {/* Hands-Free Auto-Scroll Controls */}
          <div className="flex items-center gap-1.5 bg-inset border border-paper-border rounded-xl px-2 py-1">
            <button
              onClick={() => setIsAutoScrolling(!isAutoScrolling)}
              className={`flex items-center gap-1 text-xs font-bold px-2.5 py-1 rounded-lg transition-all active:scale-95 ${
                isAutoScrolling
                  ? 'bg-accent text-accent-ink'
                  : 'bg-surface text-ink-muted hover:text-ink border border-paper-border/60'
              }`}
            >
              {isAutoScrolling ? <Pause className="w-3 h-3 fill-current" /> : <Play className="w-3 h-3 fill-current" />}
              <span>Scroll</span>
            </button>

            {[
              { value: 0.5, label: '.5x' },
              { value: 0.75, label: '.75x' },
              { value: 1, label: '1x' },
              { value: 2, label: '2x' },
            ].map((spd) => (
              <button
                key={spd.value}
                onClick={() => handleSelectScrollSpeed(spd.value)}
                className={`px-2 h-6 min-w-[28px] rounded-md text-[11px] font-bold transition-colors ${
                  teleprompterSpeed === spd.value
                    ? 'bg-accent-soft border border-accent-border text-accent'
                    : 'text-ink-muted hover:text-ink'
                }`}
                title={`Set saved scroll speed for this song to ${spd.label}`}
              >
                {spd.label}
              </button>
            ))}
          </div>

          {/* Right Action Icons: Favorite, Edit, Clear Labeled Screen Awake Pill */}
          <div className="flex items-center gap-1.5">
            <button
              onClick={handleToggleFav}
              className={`p-1.5 rounded-lg border transition-all ${
                currentSong.isFavorite
                  ? 'text-accent bg-accent-soft border-accent-border'
                  : 'text-ink-muted hover:text-ink bg-inset border-paper-border'
              }`}
              title="Favorite"
            >
              <Star className={`w-4 h-4 ${currentSong.isFavorite ? 'fill-current' : ''}`} />
            </button>

            {onEditSong && (
              <button
                onClick={() => onEditSong(currentSong)}
                className="p-1.5 rounded-lg bg-inset border border-paper-border text-ink-muted hover:text-accent hover:bg-accent-soft transition-colors"
                title="Edit Lyrics"
              >
                <Edit3 className="w-4 h-4" />
              </button>
            )}

            <button
              onClick={handleToggleWakeLock}
              title={
                isWakeLockActive
                  ? 'Screen stays awake while viewing lyrics (tap to allow normal sleep)'
                  : 'Normal screen timeout (tap to keep screen awake)'
              }
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 border transition-all active:scale-95 ${
                isWakeLockActive
                  ? 'text-sage bg-sage-soft border-sage-border'
                  : 'text-ink-muted bg-inset border-paper-border'
              }`}
            >
              {isWakeLockActive ? (
                <>
                  <Sun className="w-3.5 h-3.5" />
                  <span>Awake</span>
                </>
              ) : (
                <>
                  <Moon className="w-3.5 h-3.5" />
                  <span>Auto</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Notebook Page Body */}
      <div ref={containerRef} className="flex-1 px-3 sm:px-6 py-4 max-w-2xl w-full mx-auto">
        {isHighlightActive && onClearHighlight && (
          <div className="mb-3 px-3.5 py-2 rounded-xl bg-accent-soft border border-accent-border flex items-center justify-between gap-2 text-xs">
            <span className="text-ink font-medium flex items-center gap-1.5">
              <Quote className="w-3.5 h-3.5 text-accent shrink-0" />
              Jumped to matching quote snippet
            </span>
            <button
              onClick={onClearHighlight}
              className="text-accent font-bold hover:underline shrink-0"
            >
              Clear highlight
            </button>
          </div>
        )}

        <div className="relative bg-elevated border border-paper-border rounded-2xl shadow-md overflow-hidden">
          {/* Classic Vertical Terracotta Notebook Margin Line */}
          <div
            className="absolute top-0 bottom-0 left-6 sm:left-8 w-px pointer-events-none"
            style={{ backgroundColor: 'var(--paper-margin)' }}
          />

          {/* Notebook Binder Holes Visual Accent */}
          <div className="absolute top-6 bottom-6 left-2 sm:left-3 flex flex-col justify-between pointer-events-none opacity-65">
            <span className="w-2.5 h-2.5 rounded-full bg-paper border border-paper-border shadow-inner" />
            <span className="w-2.5 h-2.5 rounded-full bg-paper border border-paper-border shadow-inner" />
            <span className="w-2.5 h-2.5 rounded-full bg-paper border border-paper-border shadow-inner" />
          </div>

          {/* Song Title, Artist & Performance Notes Header on the Notebook Sheet */}
          <div className="pl-10 sm:pl-12 pr-5 pt-5 pb-4 border-b border-paper-border bg-surface space-y-2.5">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h1 className="font-serif text-lg sm:text-xl font-bold text-ink break-words leading-snug">
                  {currentSong.trackName}
                </h1>
                <p className="text-xs sm:text-sm text-accent font-semibold break-words mt-1">
                  {currentSong.artistName}
                  {currentSong.albumName ? (
                    <span className="text-ink-muted font-normal"> • {currentSong.albumName}</span>
                  ) : null}
                </p>
              </div>

              {!isEditingNote && (
                <button
                  onClick={() => {
                    setNoteDraft(currentSong.notes || '');
                    setIsEditingNote(true);
                  }}
                  className="px-2.5 py-1 rounded-lg bg-inset hover:bg-accent-soft border border-paper-border text-[11px] font-semibold text-accent flex items-center gap-1 shrink-0 active:scale-95"
                  title="Add or edit performance notes (Capo, Key, Tempo)"
                >
                  <StickyNote className="w-3 h-3 text-accent" />
                  <span>{currentSong.notes ? 'Edit Note' : '+ Note'}</span>
                </button>
              )}
            </div>

            {/* Performance Note Display or Inline Editor */}
            {isEditingNote ? (
              <div className="flex items-center gap-2 pt-1">
                <input
                  type="text"
                  value={noteDraft}
                  onChange={(e) => setNoteDraft(e.target.value)}
                  placeholder="Performance note (e.g. Capo 2 • Key of G • Start slow)..."
                  className="flex-1 bg-elevated border border-accent-border rounded-xl px-3 py-1.5 text-xs text-ink placeholder-ink-subtle focus:outline-none focus:border-accent"
                  autoFocus
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleSaveInlineNote();
                    if (e.key === 'Escape') setIsEditingNote(false);
                  }}
                />
                <button
                  onClick={handleSaveInlineNote}
                  className="px-3 py-1.5 rounded-xl bg-accent text-accent-ink font-bold text-xs flex items-center gap-1 shrink-0 active:scale-95"
                >
                  <Check className="w-3.5 h-3.5" /> Save
                </button>
                <button
                  onClick={() => setIsEditingNote(false)}
                  className="p-1.5 rounded-xl bg-inset border border-paper-border text-ink-muted hover:text-ink shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : currentSong.notes ? (
              <div
                onClick={() => {
                  setNoteDraft(currentSong.notes || '');
                  setIsEditingNote(true);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-accent-soft border border-accent-border text-ink text-xs font-medium cursor-pointer hover:opacity-90 transition-opacity"
                title="Tap to edit note"
              >
                <StickyNote className="w-3.5 h-3.5 text-accent shrink-0" />
                <span>{currentSong.notes}</span>
              </div>
            ) : null}
          </div>

          {/* Ruled Paper Lyrics Content Area */}
          <div className="pl-10 sm:pl-12 pr-5 py-6 notebook-ruled">
            <div className={`break-words text-ink font-serif tracking-normal ${fontSizes[fontSize]}`}>
              {cleanLyrics.split('\n').map((line, idx) => {
                const trimmed = line.trim();
                const inHighlightWindow =
                  isHighlightActive &&
                  highlightSnippet &&
                  Math.abs(idx - highlightSnippet.lineIndex) <= 1;
                const isExactTargetLine =
                  isHighlightActive && highlightSnippet?.lineIndex === idx;

                if (!trimmed) {
                  return <div key={idx} className="h-4" />;
                }
                if (SECTION_MARKER_REGEX.test(trimmed)) {
                  return (
                    <div
                      key={idx}
                      className="mt-5 first:mt-0 mb-1.5 inline-block px-2.5 py-0.5 rounded-lg bg-accent-soft border border-accent-border text-accent font-sans font-extrabold text-xs sm:text-sm uppercase tracking-wider"
                    >
                      {trimmed.replace(/^\[|\]$/g, '')}
                    </div>
                  );
                }
                return (
                  <div
                    key={idx}
                    ref={isExactTargetLine ? highlightedLineRef : undefined}
                    className={`whitespace-pre-wrap ${
                      inHighlightWindow
                        ? 'bg-highlight/70 border-l-2 border-accent pl-2 -ml-2 rounded-r'
                        : ''
                    }`}
                  >
                    {isExactTargetLine && highlightSnippet
                      ? renderMatchedTerms(line, highlightSnippet.terms)
                      : line}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Bottom Previous / Next Open Tab Navigation Footer */}
          {openSongs.length > 1 && onSelectOpenSong && (
            <div className="pl-10 sm:pl-12 pr-5 py-4 border-t border-paper-border bg-surface flex items-center justify-between gap-2">
              <button
                onClick={() => prevOpenSong && onSelectOpenSong(prevOpenSong)}
                disabled={!prevOpenSong}
                className="flex-1 py-2.5 px-3 rounded-xl bg-inset hover:bg-accent-soft disabled:opacity-35 disabled:pointer-events-none border border-paper-border text-left flex items-center gap-2 active:scale-98 transition-all min-w-0"
              >
                <ChevronLeft className="w-4 h-4 text-accent shrink-0" />
                <div className="min-w-0">
                  <div className="text-[10px] uppercase tracking-wider text-ink-muted font-bold">
                    Previous Tab
                  </div>
                  <div className="text-xs font-bold text-ink truncate">
                    {prevOpenSong ? prevOpenSong.trackName : 'Start of Tabs'}
                  </div>
                </div>
              </button>

              <div className="text-[11px] font-bold text-ink-muted px-2 shrink-0">
                {currentTabIndex + 1} / {openSongs.length}
              </div>

              <button
                onClick={() => nextOpenSong && onSelectOpenSong(nextOpenSong)}
                disabled={!nextOpenSong}
                className="flex-1 py-2.5 px-3 rounded-xl bg-inset hover:bg-accent-soft disabled:opacity-35 disabled:pointer-events-none border border-paper-border text-right flex items-center justify-end gap-2 active:scale-98 transition-all min-w-0"
              >
                <div className="min-w-0">
                  <div className="text-[10px] uppercase tracking-wider text-ink-muted font-bold">
                    Next Tab
                  </div>
                  <div className="text-xs font-bold text-accent truncate">
                    {nextOpenSong ? nextOpenSong.trackName : 'End of Tabs'}
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-accent shrink-0" />
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
