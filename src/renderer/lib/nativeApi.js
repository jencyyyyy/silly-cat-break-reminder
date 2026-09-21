// Replacement for the old Electron `window.electronAPI` (exposed via
// preload.cjs + contextBridge). Same shape, backed by Tauri commands/events
// instead of ipcRenderer, so App.jsx / SettingsModal.jsx / OnboardingModal.jsx
// barely had to change.
import { invoke, convertFileSrc } from '@tauri-apps/api/core';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { listen } from '@tauri-apps/api/event';
import { isEnabled as isAutostartEnabled, enable as enableAutostart, disable as disableAutostart } from '@tauri-apps/plugin-autostart';

const appWindow = getCurrentWindow();

export const nativeAPI = {
  // Settings & Storage
  getSettings: () => invoke('get_settings'),
  saveSettings: (settings) => invoke('save_settings', { settings }),
  getLoginItemSettings: () => isAutostartEnabled(),
  setLoginItemSettings: async (enabled) => {
    if (enabled) {
      await enableAutostart();
    } else {
      await disableAutostart();
    }
    return isAutostartEnabled();
  },
  saveCustomAudio: async (soundType, base64Data, extension) => {
    const path = await invoke('save_custom_audio', { soundType, base64Data, extension });
    return path ? convertFileSrc(path) : null;
  },

  // Window & Mouse Forwarding
  // Toggles WS_EX_TRANSPARENT on the Win32 HWND via Tauri's window plugin.
  // MUST be driven by app state (idle vs. visible), never by hover events —
  // hover events cannot fire when the window is already in ignore mode.
  setIgnoreMouseEvents: (ignore) => {
    appWindow.setIgnoreCursorEvents(ignore).catch(() => {});
  },
  closeApp: () => invoke('close_app'),

  // Event Listeners from Rust backend / System Tray
  // Each returns the Promise<UnlistenFn> from @tauri-apps/api/event so
  // callers can clean up on unmount if they choose to.
  onTriggerReminder: (callback) => listen('trigger-reminder', (e) => callback(e.payload)),
  onOpenSettings: (callback) => listen('open-settings', () => callback()),
  onDrinkWater: (callback) => listen('action-drink', () => callback()),
  onSnoozeReminder: (callback) => listen('action-snooze', () => callback()),
  onIdleStatus: (callback) => listen('idle-status', (e) => callback(e.payload)),
  onPowerSuspend: (callback) => listen('power-suspend', () => callback()),
  onPowerResume: (callback) => listen('power-resume', () => callback()),
  onTogglePause: (callback) => listen('toggle-pause', (e) => callback(e.payload)),
};
