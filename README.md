# LyricVault (v1.8.3) — Standalone Offline Android Lyric Journal & Quotes Notebook

**LyricVault** is a standalone, offline-first Android application styled as a warm **Lyric Journal & Quotes Notebook** with both Light Paper and Dark Leather themes. It lets you search, store locally, organize, discover lyric quotes/snippets offline, and read song lyrics anytime powered by **LRCLIB** and open lyrics databases.

- **Project Path**: `C:\projects\active\LyricVault`
- **GitHub Repository**: `https://github.com/DavidMCoy/LyricVault`

---

## 🌟 Key Features (v1.8.3)

### 1. Warm Journal Aesthetic & Light / Dark Themes
- **Warm Paper & Evening Leather Themes**: Soft, low-eye-strain parchment (`#F5EFE6` / `#FBF8F1`) in Light mode and warm leather/charcoal (`#171412` / `#211D1A`) in Dark mode, with a 3-state **System / Light Paper / Dark Journal** selector in Settings.
- **Ruled Notebook Sheets & Terracotta Margin**: Authentic lined journal sheets with serif typography, binder holes, and warm bookbinding tab accents.
- **Matching Journal Launcher Icon**: Custom Android adaptive icon and web/PWA SVG icons featuring an ivory ruled journal with saddle-tan spine, sage bookmark ribbon, and musical note.

### 2. Offline Quotes & Lyric Inspiration Tab (`Quotes`)
- **Keyword & Phrase Search**: Search across all saved lyrics offline and inspect 3-line context snippets with matched words highlighted.
- **Situational & Mood Chips**: 10 offline themes (*Road Trip, Heartbreak, Resilience, Nostalgia, Freedom, Night & Rain, Love, Hope, Rebellion, Good Times*).
- **"Inspire Me" Lyric Spark**: Pulls a random 2–4 line stanza from your library, with **Artist** and **★ Favorites Only** scope filters.
- **Jump Straight to the Line**: Tap **Open Song** on any quote to open that song in the Notebook and scroll directly to the highlighted lines.

### 3. Tabbed Lyric Notebook & Address-Book A–Z Index
- **Prominent `By Artist | By Song` Toggle**: Always-visible segmented switch (remembered across restarts) plus auto-expanding artist groups when filtering in the Index.
- **Physical Address-Book `A–Z` Index Tabs**: Vertical index tabs (`ALL`, `★`, `A`–`Z`, `#`) along the right edge of the Index screen.
- **Large Persistent Open Song Binder Tabs**: Keep multiple songs open at once in the Notebook view, switch between them using the top binder tab strip or bottom **`← Previous Tab` / `Next Tab →`** buttons, and automatically restore your open tabs and font size across app restarts.
- **Open Setlist in Tabs**: Load an entire Setlist into your Notebook binder tabs in order with one tap (Setlists accessible from Index).
- **Simplified Notebook Sheet**: Clean, distraction-free lyric sheet with persistent font size controls (`A-` / `A+`), **per-song saved auto-scroll speeds** (`.5x`, `.75x`, `1x`, `2x`), inline **Performance Notes** (`Capo 2 • Key of G`), automatic **`[Verse]` / `[Chorus]` section header badges**, favorite star, clear **`☀️ Awake` / `🌙 Auto`** screen wake-lock pill, and plain-text lyric editing.
- **Android Safe-Area Padding**: Built-in status bar (`pt-safe-status`) and navigation bar (`pb-safe-nav`) spacing so UI controls never crowd system bars.

### 2. Smart Band Deduplication, Sort Metadata Tags & Expanded LRCLIB Search
- **Canonical Artist Unification**: Automatically unifies artist spelling variations (e.g., `AC DC`, `Ac-Dc`, `AC-DC`, `AC/DC` → `AC/DC`; `Beatles` / `The Beatles` → `The Beatles`).
- **Dedicated Sort Tags (`artistSortName` & `trackSortName`)**: Bands starting with `"The "` are filed under their core name (`"The Beatles"` → `"Beatles, The"` under tab **`B`**; `"The Rolling Stones"` → `"Rolling Stones, The"` under tab **`R`**).
- **Expanded LRCLIB Artist Search**: Automatically deduplicates remaster/album versions in search results, provides dedicated Artist & Song Title filter fields, and includes a **"Find More Songs on LRCLIB"** button to pull 50–100+ unique songs per artist.
- **One-Tap Library Cleanup**: Run **"Deduplicate & Normalize Library"** in Settings anytime to merge duplicate artists and songs.

### 3. True 100% Offline Local Storage
- **IndexedDB (`LyricVaultDB`)**: Stores all lyrics, setlists, and linked audio files directly on your phone.
- **Safe In-Place APK Updates**: Installing a new `LyricVault.apk` updates the app in place without erasing your saved songs or setlists.
- **Preloaded "Top 100 Greatest Songs of All Time"**: Pre-seeded with 100 classic tracks and a ready-to-use setlist.

### 5. GitHub Cloud App Updater & Offline Security (Settings)
- **Live Version Check (Online Only)**: Checks `https://raw.githubusercontent.com/DavidMCoy/LyricVault/main/package.json` against the installed version (`v1.8.3`) only when an active internet connection is present.
- **Strict Offline-First Hardening**: Enforces HTTPS-only connections (`cleartextTrafficPermitted="false"`, `allowMixedContent: false`), strict Content Security Policy locking `connect-src` to LRCLIB and GitHub only, and schema-validated JSON backup imports.
- **Direct APK Updates**: Download the latest `LyricVault.apk` directly from `https://github.com/DavidMCoy/LyricVault/raw/main/LyricVault.apk`.

---

## 🛠️ Build & Push Workflow (`build-and-push.ps1`)

To build the web assets, sync Capacitor, compile `LyricVault.apk` with Gradle, and push to GitHub in one step, run in PowerShell:

```powershell
powershell -ExecutionPolicy Bypass -File "C:\projects\active\LyricVault\build-and-push.ps1"
```

### Local Wi-Fi APK Preview Server
To serve the project and `LyricVault.apk` over your local home Wi-Fi (`http://192.168.1.8:3000/LyricVault.apk`):

```powershell
cd "C:\projects\active\LyricVault"
npx.cmd vite preview --host --port 3000
```
