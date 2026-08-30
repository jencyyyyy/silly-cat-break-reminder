# Silly Cat Break Reminder (Desktop App)

A Windows desktop break companion. A black-and-white cat pops up across your screen at intervals you set, to remind you to get up, stretch, and step away from the screen for a bit.

---

## Key Features

- **Three Cat Poses**: ceiling drop (dangling paws), side-edge climb, and a full stretch pose, each with its own set of quotes.
- **Zero-Repeat Queue**: cycles through all 3 poses in random order before reshuffling, so you don't see the same one twice in a row.
- **Dual Timer System**:
  - **Get-Up Reminder Interval**: 30 min default (configurable 5–90 min) — how often the cat shows up.
  - **After-Confirm Timer**: 20 min default (configurable 5–60 min) — how long until the next reminder after you click "I GOT UP".
  - **Snooze Timer**: 5 min default (configurable 1–15 min).
  - **Active Tracking**: pauses the countdown during system idle (over 60s) and computer sleep.
- **Windows System Tray Companion**: right-click menu with "I Got Up", "Test Reminder", "Settings", "Pause / Resume", and "Exit". Closing the settings window keeps the app running quietly in the background.
- **Auto-Start with Windows**: toggleable via Settings, using `app.setLoginItemSettings`.
- **Procedural Audio & Custom Sound Uploads**: built-in Web Audio synthesis, with support for custom MP3/WAV uploads stored in `userData`.
- **Daily Stats**: tracks breaks taken, reminders delivered, and day streak.

---

## Get Running

```bash
npm install
npm start          # dev mode with hot reload
```

To ship it:

```bash
npm run build
npm run dist:win        # installer (nsis + portable)
# or
npm run dist:portable   # portable .exe only
```

Production binaries land in the `release/` folder:

| File | Type | Description |
| :--- | :--- | :--- |
| `release/Silly Cat Break Reminder Setup 1.0.0.exe` | Windows NSIS Installer | Installs to Windows AppData, adds Start Menu entry, Desktop shortcut, and registers in Windows Settings / Installed Apps for clean uninstall. |
| `release/Silly Cat Break Reminder 1.0.0.exe` | Portable Standalone `.exe` | Single `.exe` file that runs immediately anywhere without installation. |
| `release/win-unpacked/` | Unpacked Executable Folder | Direct folder distribution with `Silly Cat Break Reminder.exe`. |

---

## User Data & Persistence Location

All user configuration, statistics, and uploaded custom sound files are stored in the Windows user profile:
`%APPDATA%/silly-cat-break-reminder/` (`app.getPath('userData')`)
- `settings.json` — user preferences and intervals.
- `sounds/` — uploaded custom audio files.
- `app.log` — operational logs.

---

## Project Structure Notes

- `src/renderer/utils/catAssets.js` — the 3 cat poses, their entrance/exit animations, screen positions, and quote sets. Add more poses here, or swap in different art under `src/renderer/assets/cat/` using the same import pattern.
- `src/renderer/components/CatCharacter.jsx` — renders whichever cat asset is active.
- `src/main/main.cjs` / `preload.cjs` — Electron main process: tray icon, idle/sleep monitoring, settings persistence. Unchanged from the underlying template, since none of it was theme-specific.
- `build/icon.ico` / `build/icon.png` — the app icon, generated from the side-climb cat pose.
