import { Song, Playlist } from '../types/lyrics';
import { db } from '../services/db';
import { parseLRC, stripLrcTags } from './lrcParser';
import { normalizeSongMetadata } from './artistNormalizer';

export interface LibraryBackup {
  version: 1;
  exportedAt: number;
  songs: Song[];
  playlists: Playlist[];
}

const MAX_BACKUP_FILE_BYTES = 25 * 1024 * 1024; // 25 MB
const MAX_LYRIC_FILE_BYTES = 2 * 1024 * 1024;   // 2 MB
const ALLOWED_SOURCES = new Set<Song['source']>(['lrclib', 'openlyrics', 'custom', 'file']);

function isPlainRecord(val: unknown): val is Record<string, unknown> {
  return typeof val === 'object' && val !== null && !Array.isArray(val);
}

function readRequiredString(
  obj: Record<string, unknown>,
  field: string,
  maxLen: number,
  context: string
): string {
  const val = obj[field];
  if (typeof val !== 'string') {
    throw new Error(`Invalid backup (${context}): "${field}" must be a text string.`);
  }
  const trimmed = val.trim();
  if (!trimmed) {
    throw new Error(`Invalid backup (${context}): "${field}" cannot be empty.`);
  }
  return trimmed.slice(0, maxLen);
}

function readOptionalString(
  obj: Record<string, unknown>,
  field: string,
  maxLen: number
): string | undefined {
  const val = obj[field];
  if (val === undefined || val === null) return undefined;
  if (typeof val !== 'string') return undefined;
  return val.trim().slice(0, maxLen);
}

function sanitizeSongRecord(raw: unknown, index: number): Song {
  const ctx = `song #${index + 1}`;
  if (!isPlainRecord(raw)) {
    throw new Error(`Invalid backup (${ctx}): expected an object.`);
  }

  const id = readRequiredString(raw, 'id', 128, ctx);
  const trackName = readRequiredString(raw, 'trackName', 300, ctx);
  const artistName = readRequiredString(raw, 'artistName', 300, ctx);

  const now = Date.now();
  const sourceVal = typeof raw.source === 'string' && ALLOWED_SOURCES.has(raw.source as Song['source'])
    ? (raw.source as Song['source'])
    : 'custom';

  const duration =
    typeof raw.duration === 'number' && Number.isFinite(raw.duration) && raw.duration >= 0
      ? raw.duration
      : 0;

  const addedAt =
    typeof raw.addedAt === 'number' && Number.isFinite(raw.addedAt) && raw.addedAt > 0
      ? raw.addedAt
      : now;

  const updatedAt =
    typeof raw.updatedAt === 'number' && Number.isFinite(raw.updatedAt) && raw.updatedAt > 0
      ? raw.updatedAt
      : addedAt;

  const plainLyrics =
    typeof raw.plainLyrics === 'string' ? raw.plainLyrics.slice(0, 250_000) : '';
  const syncedLyrics =
    typeof raw.syncedLyrics === 'string' ? raw.syncedLyrics.slice(0, 250_000) : '';

  const tags = Array.isArray(raw.tags)
    ? raw.tags
        .filter((t): t is string => typeof t === 'string' && t.trim().length > 0)
        .map((t) => t.trim().slice(0, 64))
        .slice(0, 50)
    : undefined;

  const scrollSpeed =
    typeof raw.scrollSpeed === 'number' &&
    Number.isFinite(raw.scrollSpeed) &&
    raw.scrollSpeed >= 0.25 &&
    raw.scrollSpeed <= 4
      ? raw.scrollSpeed
      : undefined;

  const offsetMs =
    typeof raw.offsetMs === 'number' &&
    Number.isFinite(raw.offsetMs) &&
    Math.abs(raw.offsetMs) <= 600_000
      ? raw.offsetMs
      : undefined;

  // Construct a clean, strictly whitelisted Song object (prevents prototype pollution / garbage fields)
  const cleanSong: Song = {
    id,
    trackName,
    artistName,
    artistSortName: readOptionalString(raw, 'artistSortName', 300),
    trackSortName: readOptionalString(raw, 'trackSortName', 300),
    albumName: readOptionalString(raw, 'albumName', 300) ?? '',
    duration,
    instrumental: typeof raw.instrumental === 'boolean' ? raw.instrumental : false,
    plainLyrics,
    syncedLyrics,
    source: sourceVal,
    addedAt,
    updatedAt,
    isFavorite: typeof raw.isFavorite === 'boolean' ? raw.isFavorite : false,
    ...(tags && tags.length > 0 ? { tags } : {}),
    ...(readOptionalString(raw, 'notes', 2000) !== undefined
      ? { notes: readOptionalString(raw, 'notes', 2000) }
      : {}),
    ...(scrollSpeed !== undefined ? { scrollSpeed } : {}),
    ...(offsetMs !== undefined ? { offsetMs } : {}),
    ...(readOptionalString(raw, 'audioFileName', 256)
      ? { audioFileName: readOptionalString(raw, 'audioFileName', 256) }
      : {}),
    ...(readOptionalString(raw, 'audioFileBlobKey', 256)
      ? { audioFileBlobKey: readOptionalString(raw, 'audioFileBlobKey', 256) }
      : {}),
  };

  return normalizeSongMetadata(cleanSong);
}

function sanitizePlaylistRecord(raw: unknown, index: number): Playlist {
  const ctx = `playlist #${index + 1}`;
  if (!isPlainRecord(raw)) {
    throw new Error(`Invalid backup (${ctx}): expected an object.`);
  }

  const id = readRequiredString(raw, 'id', 128, ctx);
  const name = readRequiredString(raw, 'name', 200, ctx);

  if (!Array.isArray(raw.songIds)) {
    throw new Error(`Invalid backup (${ctx}): "songIds" must be an array.`);
  }

  const seenIds = new Set<string>();
  const songIds: string[] = [];
  for (const sid of raw.songIds) {
    if (typeof sid !== 'string' || !sid.trim()) {
      throw new Error(`Invalid backup (${ctx}): every entry in "songIds" must be a non-empty string.`);
    }
    const cleanId = sid.trim().slice(0, 128);
    if (!seenIds.has(cleanId)) {
      seenIds.add(cleanId);
      songIds.push(cleanId);
    }
    if (songIds.length >= 5000) break;
  }

  const now = Date.now();
  const createdAt =
    typeof raw.createdAt === 'number' && Number.isFinite(raw.createdAt) && raw.createdAt > 0
      ? raw.createdAt
      : now;
  const updatedAt =
    typeof raw.updatedAt === 'number' && Number.isFinite(raw.updatedAt) && raw.updatedAt > 0
      ? raw.updatedAt
      : createdAt;

  const rawColor = readOptionalString(raw, 'color', 16);
  const color = rawColor && /^#[0-9a-fA-F]{3,8}$/.test(rawColor) ? rawColor : undefined;

  return {
    id,
    name,
    description: readOptionalString(raw, 'description', 1000),
    songIds,
    createdAt,
    updatedAt,
    ...(color ? { color } : {}),
    ...(readOptionalString(raw, 'icon', 32)
      ? { icon: readOptionalString(raw, 'icon', 32) }
      : {}),
  };
}

/**
 * Validates and sanitizes a parsed backup payload before anything touches IndexedDB.
 */
export function validateAndSanitizeBackup(raw: unknown): LibraryBackup {
  if (!isPlainRecord(raw)) {
    throw new Error('Invalid backup format: root must be a JSON object.');
  }

  if (
    raw.version !== undefined &&
    (typeof raw.version !== 'number' || !Number.isInteger(raw.version) || raw.version < 1)
  ) {
    throw new Error('Invalid backup format: unsupported backup version.');
  }

  if (!Array.isArray(raw.songs)) {
    throw new Error('Invalid backup format: missing "songs" array.');
  }

  const songs = raw.songs.map((song, idx) => sanitizeSongRecord(song, idx));

  let playlists: Playlist[] = [];
  if (raw.playlists !== undefined) {
    if (!Array.isArray(raw.playlists)) {
      throw new Error('Invalid backup format: "playlists" must be an array.');
    }
    playlists = raw.playlists.map((pl, idx) => sanitizePlaylistRecord(pl, idx));
  }

  const exportedAt =
    typeof raw.exportedAt === 'number' && Number.isFinite(raw.exportedAt) && raw.exportedAt > 0
      ? raw.exportedAt
      : Date.now();

  return {
    version: 1,
    exportedAt,
    songs,
    playlists,
  };
}

/**
 * Exports single song as .lrc or .txt download or triggers Android Native Share
 */
export async function downloadSongLyrics(song: Song, format: 'lrc' | 'txt' = 'lrc') {
  const isLrc = format === 'lrc' && Boolean(song.syncedLyrics);
  const content = isLrc 
    ? (song.syncedLyrics || '') 
    : (song.plainLyrics || stripLrcTags(song.syncedLyrics || ''));
  
  const cleanTitle = `${song.artistName} - ${song.trackName}`.replace(/[/\\?%*:|"<>]/g, '-');
  const filename = `${cleanTitle}.${format}`;
  const mimeType = format === 'lrc' ? 'application/x-subrip' : 'text/plain';

  // Check for Web Share API on Android (with files)
  if (navigator.canShare && navigator.share) {
    try {
      const file = new File([content], filename, { type: 'text/plain' });
      if (navigator.canShare({ files: [file] })) {
        await navigator.share({
          files: [file],
          title: song.trackName,
          text: `Lyrics for ${song.trackName} by ${song.artistName}`,
        });
        return;
      }
    } catch (e) {
      console.log('Share canceled or fallback to download', e);
    }
  }

  // Fallback to browser download link
  const blob = new Blob([content], { type: `${mimeType};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * Exports entire local library and playlists as JSON file
 */
export async function exportFullBackup(): Promise<void> {
  const songs = await db.songs.toArray();
  const playlists = await db.playlists.toArray();

  const backup: LibraryBackup = {
    version: 1,
    exportedAt: Date.now(),
    songs,
    playlists,
  };

  const jsonStr = JSON.stringify(backup, null, 2);
  const filename = `oh-that-song-backup-${new Date().toISOString().slice(0, 10)}.json`;

  const blob = new Blob([jsonStr], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * Imports entire local library from JSON backup after validating schema and sanitizing records
 */
export async function importFullBackup(file: File): Promise<{ songsAdded: number; playlistsAdded: number }> {
  if (file.size > MAX_BACKUP_FILE_BYTES) {
    throw new Error('Backup file is too large (maximum 25 MB).');
  }

  const text = await file.text();
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('Invalid backup file: not valid JSON.');
  }

  const validated = validateAndSanitizeBackup(parsed);

  await db.transaction('rw', db.songs, db.playlists, async () => {
    if (validated.songs.length > 0) {
      await db.songs.bulkPut(validated.songs);
    }
    if (validated.playlists.length > 0) {
      await db.playlists.bulkPut(validated.playlists);
    }
  });

  return {
    songsAdded: validated.songs.length,
    playlistsAdded: validated.playlists.length,
  };
}

/**
 * Imports an individual .lrc or .txt file directly from the phone storage
 */
export async function importLrcFile(file: File): Promise<Song> {
  if (file.size > MAX_LYRIC_FILE_BYTES) {
    throw new Error('Lyric file is too large (maximum 2 MB).');
  }

  const text = await file.text();
  const parsed = parseLRC(text);

  // Derive artist and title from tags or filename
  const fileNameWithoutExt = file.name.replace(/\.[^/.]+$/, '');
  let artist = parsed.metadata.artist || parsed.metadata.ar || 'Unknown Artist';
  let title = parsed.metadata.title || parsed.metadata.ti || fileNameWithoutExt;

  // If filename is "Artist - Title" format
  if (artist === 'Unknown Artist' && fileNameWithoutExt.includes(' - ')) {
    const parts = fileNameWithoutExt.split(' - ');
    artist = parts[0].trim();
    title = parts.slice(1).join(' - ').trim();
  }

  const song: Song = {
    id: `local-file-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
    trackName: title,
    artistName: artist,
    albumName: parsed.metadata.album || parsed.metadata.al || '',
    duration: 0,
    instrumental: false,
    syncedLyrics: parsed.hasSync ? text : undefined,
    plainLyrics: parsed.plainText || stripLrcTags(text),
    source: 'file',
    addedAt: Date.now(),
    updatedAt: Date.now(),
    isFavorite: false,
    offsetMs: parsed.metadata.offset ? parseInt(parsed.metadata.offset, 10) : 0,
  };

  await db.songs.put(song);
  return song;
}
