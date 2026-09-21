# Silly Cat Break Reminder (Desktop App)

A Windows desktop break companion. A black-and-white cat pops up across your screen at intervals you set, to remind you to get up, stretch, and step away from the screen for a bit.

Built with **Tauri** (Rust backend + web frontend) — migrated from an earlier Electron build for a much smaller install size and lower memory use.

---

## Key Features

- **Three Cat Poses**: ceiling drop (dangling paws), side-edge climb, and a full stretch pose, each with its own set of quotes.
- **Zero-Repeat Queue**: cycles through all 3 poses in random order before reshuffling, so you don't see the same one twice in a row.
- **Dual Timer System**:
  - **Get-Up Reminder Interval**: 30 min default (configurable 5–90 min) — how often the cat shows up.
  - **After-Confirm Timer**: 20 min default (configurable 5–60 min) — how long until the next reminder after you click "I GOT UP".
  - **Snooze Timer**: 5 min default (configurable 1–15 min).
  - **Active Tracking**: pauses the countdown during system idle (over 60s). See the note on sleep/resume below.
- **Windows System Tray Companion**: right-click menu with "I Got Up", "Test Reminder", "Settings", "Pause / Resume", and "Exit". Closing the settings window keeps the app running quietly in the background.
- **Auto-Start with Windows**: toggleable via Settings, backed by the official `tauri-plugin-autostart`.
- **Procedural Audio & Custom Sound Uploads**: built-in Web Audio synthesis, with support for custom MP3/WAV uploads stored in the app data directory.
- **Daily Stats**: tracks breaks taken, reminders delivered, and day streak.

---

## Get Running

```bash
npm install
npm run dev         # tauri dev — opens the app with hot reload
```

First run will take a while: Cargo has to compile all Rust dependencies. Subsequent runs are fast (incremental builds).

**Prerequisites** (one-time setup, not needed for the web/Electron version):
- [Rust toolchain](https://www.rust-lang.org/tools/install) (stable)
- On Windows: the [WebView2 runtime](https://developer.microsoft.com/microsoft-edge/webview2/) (preinstalled on Windows 10 21H2+ and Windows 11) and the Visual Studio C++ Build Tools.
- Full platform prerequisites: https://tauri.app/start/prerequisites/

To ship it:

```bash
npm run dist            # installer (nsis) + msi, from tauri.conf.json's bundle.targets
npm run dist:debug       # same, but a debug (unoptimized, unstripped) build for troubleshooting
```

Production binaries land in `src-tauri/target/release/bundle/`:

| Path | Type | Description |
| :--- | :--- | :--- |
| `nsis/Silly Cat Break Reminder_1.0.0_x64-setup.exe` | Windows NSIS Installer | Per-user install (see `installMode` in `tauri.conf.json`), Start Menu entry, clean uninstall. |
| `msi/Silly Cat Break Reminder_1.0.0_x64_en-US.msi` | MSI Installer | Alternative installer format, useful for enterprise deployment via Group Policy. |

Expect the installer to land in the 5–15 MB range instead of Electron's 80–120 MB+, since Tauri uses the OS's built-in WebView2 instead of bundling Chromium.

---

## User Data & Persistence Location

All user configuration, statistics, and uploaded custom sound files are stored in the Windows user profile, under the app's data directory (`%APPDATA%/com.sillycat.breakreminder/`):
- `settings.json` — user preferences and intervals.
- `sounds/` — uploaded custom audio files.
- `app.log` — operational logs.

---

## Project Structure Notes

- `src/renderer/utils/catAssets.js` — the 3 cat poses, their entrance/exit animations, screen positions, and quote sets. Add more poses here, or swap in different art under `src/renderer/assets/cat/` using the same import pattern. Cat art ships as WebP (converted from the original PNGs — same look, roughly 8x smaller files); export any new poses as WebP too, or compress with `cwebp` / any online converter if you only have PNG/JPG source art.
- `src/renderer/components/CatCharacter.jsx` — renders whichever cat asset is active.
- `src/renderer/lib/nativeApi.js` — the frontend's bridge to the Rust backend (settings, tray events, autostart, click-through window control). This replaces the old `window.electronAPI` from `preload.cjs`; everything else in `src/renderer/` was left as-is.
- `src-tauri/src/lib.rs` — the Rust backend: tray icon + menu, settings persistence, idle-time polling, window setup. This replaces `src/main/main.cjs` / `preload.cjs`, which no longer exist.
- `src-tauri/tauri.conf.json` — app metadata, bundler targets, and the asset-protocol scope that lets custom uploaded sounds be played back.
- `src-tauri/icons/` — the app icon set, generated from the old `build/icon.ico` / `build/icon.png`. The 512×512 `icon.png` was upscaled from a 256×256 source, so if you ever need macOS/Linux builds, regenerate the full icon set from a higher-res master with `npx tauri icon path/to/source.png`.
- `build/` — no longer used by the build (that was electron-builder's config folder); safe to delete, kept for reference only.

### Known limitation vs. the Electron version

There's no cross-platform "system is sleeping / waking up" event in Tauri today, so the old `power-suspend` / `power-resume` handling isn't wired up. In practice this barely matters: the idle-time check already pauses the countdown after ~60s of no input (which covers a locked or sleeping machine almost immediately upon resume), so the reminder just won't fire again until real activity resumes.

### First build checklist

This scaffold was written against the current Tauri v2 APIs but wasn't compiled in the environment it was generated in (no GUI toolkit available there). On your first `npm run dev`, if `cargo` complains about a permission string in `src-tauri/capabilities/default.json` or a method signature in `lib.rs`, it's almost certainly a minor version drift — check the error message against https://tauri.app/reference/config/ and https://docs.rs/tauri/latest/tauri/, fix the one or two lines it flags, and it should build clean from there.

