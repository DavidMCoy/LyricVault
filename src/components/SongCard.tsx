import React, { useState } from 'react';
import { BookOpen, Bookmark, BookmarkCheck, Star, MoreVertical, Download, FileText, Edit3, Trash2, ListPlus } from 'lucide-react';
import { Song, SearchResultItem } from '../types/lyrics';
import { downloadSongLyrics } from '../utils/exportImport';
import { useBackOverlay } from '../utils/navigationHistory';

interface SongCardProps {
  song: Song | SearchResultItem;
  isSaved: boolean;
  isFavorite?: boolean;
  onSelect: () => void;
  onSave?: () => void;
  onToggleFavorite?: () => void;
  onDelete?: () => void;
  onEdit?: () => void;
  onAddToPlaylist?: () => void;
  showSaveButton?: boolean;
}

export const SongCard: React.FC<SongCardProps> = ({
  song,
  isSaved,
  isFavorite = false,
  onSelect,
  onSave,
  onToggleFavorite,
  onDelete,
  onEdit,
  onAddToPlaylist,
  showSaveButton = true,
}) => {
  const [showMenu, setShowMenu] = useState(false);
  useBackOverlay(showMenu, () => setShowMenu(false));

  return (
    <div className="relative group bg-elevated hover:bg-surface border border-paper-border hover:border-accent-border border-l-4 border-l-accent rounded-r-2xl rounded-l-md p-3.5 transition-all duration-200 shadow-sm active:bg-inset">
      {/* Top Header Row: Notebook Badge on Left; Open, Save, Star, Dot-Dot-Dot on Right */}
      <div className="flex items-center justify-between gap-2 pb-2 border-b border-paper-border/70">
        {/* Left: Notebook Sheet Icon & Status */}
        <div className="flex items-center gap-2 min-w-0 flex-wrap">
          <div className="w-7 h-7 rounded-lg bg-inset border border-paper-border flex items-center justify-center shrink-0">
            <FileText className="w-3.5 h-3.5 text-accent" />
          </div>

          <span className="text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
            Lyric Sheet
          </span>

          {isSaved && showSaveButton && (
            <span className="inline-flex items-center px-1.5 py-0.5 rounded-md text-[10px] font-semibold bg-sage-soft border border-sage-border text-sage">
              IN NOTEBOOK
            </span>
          )}
        </div>

        {/* Right: Open, Bookmark, Star, and More (Dot Dot Dot) Action Icons */}
        <div className="flex items-center gap-1 shrink-0">
          {/* Open Lyric Sheet Button */}
          <button
            onClick={onSelect}
            aria-label="Open lyric sheet"
            className="px-2.5 h-8 rounded-xl bg-accent-soft hover:bg-accent text-accent hover:text-accent-ink text-xs font-bold flex items-center gap-1.5 transition-all active:scale-95 border border-accent-border"
            title="Open Lyric Sheet"
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>Read</span>
          </button>

          {/* Save / Bookmark Button */}
          {showSaveButton && onSave && (
            <button
              onClick={onSave}
              aria-label={isSaved ? "Saved to Notebook" : "Save to Notebook"}
              className={`w-8 h-8 rounded-xl flex items-center justify-center transition-all active:scale-90 border ${
                isSaved
                  ? 'text-sage bg-sage-soft border-sage-border'
                  : 'text-ink-muted hover:text-ink bg-inset hover:bg-accent-soft border-paper-border'
              }`}
              title={isSaved ? "Saved to Notebook" : "Save to Notebook"}
            >
              {isSaved ? <BookmarkCheck className="w-4 h-4" /> : <Bookmark className="w-4 h-4" />}
            </button>
          )}

          {/* Favorite Star */}
          {onToggleFavorite && (
            <button
              onClick={onToggleFavorite}
              aria-label="Toggle Favorite"
              className={`w-8 h-8 rounded-xl flex items-center justify-center transition-all active:scale-90 border ${
                isFavorite
                  ? 'text-accent bg-accent-soft border-accent-border'
                  : 'text-ink-muted hover:text-ink bg-inset hover:bg-accent-soft border-paper-border'
              }`}
            >
              <Star className={`w-3.5 h-3.5 ${isFavorite ? 'fill-current' : ''}`} />
            </button>
          )}

          {/* More Actions Menu (Dot Dot Dot) */}
          <div className="relative">
            <button
              onClick={() => setShowMenu(!showMenu)}
              aria-label="More options"
              className="w-8 h-8 rounded-xl text-ink-muted hover:text-ink bg-inset hover:bg-accent-soft border border-paper-border flex items-center justify-center transition-all active:scale-90"
              title="More options"
            >
              <MoreVertical className="w-4 h-4" />
            </button>

            {showMenu && (
              <>
                <div 
                  className="fixed inset-0 z-20" 
                  onClick={() => setShowMenu(false)} 
                />
                <div className="absolute right-0 top-9 z-30 w-48 bg-elevated border border-paper-border rounded-2xl shadow-xl py-1 text-xs animate-fade-in">
                  {onAddToPlaylist && (
                    <button
                      onClick={() => { setShowMenu(false); onAddToPlaylist(); }}
                      className="w-full text-left px-3.5 py-2.5 text-ink hover:bg-inset flex items-center gap-2.5"
                    >
                      <ListPlus className="w-4 h-4 text-accent" />
                      Add to Playlist
                    </button>
                  )}

                  <button
                    onClick={() => {
                      setShowMenu(false);
                      downloadSongLyrics(song as Song, 'txt');
                    }}
                    className="w-full text-left px-3.5 py-2.5 text-ink hover:bg-inset flex items-center gap-2.5"
                  >
                    <Download className="w-4 h-4 text-ink-muted" />
                    Export Text (.TXT)
                  </button>

                  {onEdit && (
                    <button
                      onClick={() => { setShowMenu(false); onEdit(); }}
                      className="w-full text-left px-3.5 py-2.5 text-ink hover:bg-inset flex items-center gap-2.5"
                    >
                      <Edit3 className="w-4 h-4 text-accent" />
                      Edit Lyrics
                    </button>
                  )}

                  {onDelete && (
                    <button
                      onClick={() => { setShowMenu(false); onDelete(); }}
                      className="w-full text-left px-3.5 py-2.5 text-rust hover:bg-rust-soft flex items-center gap-2.5 border-t border-paper-border"
                    >
                      <Trash2 className="w-4 h-4" />
                      Remove from Notebook
                    </button>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Main Bottom Area (Full Width for Song Title, Artist, and Album) */}
      <div 
        onClick={onSelect} 
        className="pt-2.5 cursor-pointer select-none group/title"
      >
        <h3 className="font-serif text-sm sm:text-base font-bold text-ink break-words leading-snug group-hover/title:text-accent transition-colors">
          {song.trackName || (song as any).name || 'Unknown Track'}
        </h3>
        <p className="text-xs text-ink-muted break-words leading-relaxed mt-1">
          <span className="font-semibold text-ink">{song.artistName}</span>
          {song.albumName ? <span className="text-ink-subtle"> • {song.albumName}</span> : ''}
        </p>
      </div>
    </div>
  );
};
