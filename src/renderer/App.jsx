import React, { useState, useEffect, useRef, useCallback } from 'react';
import confetti from 'canvas-confetti';
import CatCharacter from './components/CatCharacter';
import SpeechBubble from './components/SpeechBubble';
import SettingsModal from './components/SettingsModal';
import OnboardingModal from './components/OnboardingModal';
import { soundSynth } from './utils/audioSynth';
import { CAT_ASSETS, SNOOZE_REPEAT_QUOTES } from './utils/catAssets';
import { nativeAPI } from './lib/nativeApi';

// Break Reminder State Machine States
const STATES = {
  IDLE_COUNTING: 'IDLE_COUNTING',
  ENTRANCE: 'ENTRANCE',
  REMINDER_VISIBLE: 'REMINDER_VISIBLE',
  ACTION_REACTING: 'ACTION_REACTING',
  WAITING: 'WAITING', // "I got up" was clicked — timer is fully paused until "I'm back"
  EXIT: 'EXIT',
};

const DEFAULT_SETTINGS = {
  reminderIntervalMinutes: 30,
  snoozeMinutes: 5,
  scale: 1.0,
  enableSound: true,
  volume: 0.6,
  pauseWhenIdle: true,
  startWithWindows: false,
  isDarkMode: false,
  firstLaunch: true,
  customSounds: {},
  stats: {
    drinksToday: 0,
    remindersToday: 0,
    streakDays: 1,
    lastDate: new Date().toDateString(),
  },
};

// Shuffling helper ensuring no immediate repetition
function shuffleAssets(assets, lastAssetId = null) {
  const shuffled = [...assets];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  if (lastAssetId && shuffled[0].id === lastAssetId && shuffled.length > 1) {
    const swap = 1 + Math.floor(Math.random() * (shuffled.length - 1));
    [shuffled[0], shuffled[swap]] = [shuffled[swap], shuffled[0]];
  }
  return shuffled;
}

export default function App() {
  const [appState, setAppState] = useState(STATES.IDLE_COUNTING);
  const [currentAsset, setCurrentAsset] = useState(CAT_ASSETS[0]);
  const [currentQuote, setCurrentQuote] = useState("Get up. Stretch those legs.");
  const [reactionText, setReactionText] = useState(null);
  const [reactionType, setReactionType] = useState(null);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isOnboardingOpen, setIsOnboardingOpen] = useState(false);
  const [isPaused, setIsPaused] = useState(false);

  // Consecutive snooze count to trigger repeat nag quotes
  const snoozeCountRef = useRef(0);
  const assetQueueRef = useRef([]);
  const lastAssetIdRef = useRef(null);
  // Tracks whether the currently-running IDLE_COUNTING countdown came from
  // the main reminder interval or from a snooze, so a settings change only
  // resyncs the countdown it actually applies to.
  const countdownSourceRef = useRef('interval'); // 'interval' | 'snooze'

  const [settings, setSettings] = useState(() => {
    try {
      const saved = localStorage.getItem('silly_cat_break_settings');
      return saved ? { ...DEFAULT_SETTINGS, ...JSON.parse(saved) } : DEFAULT_SETTINGS;
    } catch {
      return DEFAULT_SETTINGS;
    }
  });

  const [stats, setStats] = useState(() => {
    try {
      const today = new Date().toDateString();
      if (settings.stats) {
        if (settings.stats.lastDate === today) return settings.stats;
        return {
          drinksToday: 0,
          remindersToday: 0,
          streakDays: (settings.stats.streakDays || 1) + 1,
          lastDate: today,
        };
      }
      return { drinksToday: 0, remindersToday: 0, streakDays: 1, lastDate: today };
    } catch {
      return { drinksToday: 0, remindersToday: 0, streakDays: 1, lastDate: new Date().toDateString() };
    }
  });

  const [remainingSeconds, setRemainingSeconds] = useState(settings.reminderIntervalMinutes * 60);
  const [idleSeconds, setIdleSeconds] = useState(0);

  // Keep the countdown honest: if the interval setting changes (slider drag,
  // or the backend settings arriving after launch) while the main timer is
  // actively running, resync remainingSeconds to the new value immediately.
  // Without this, a running countdown keeps ticking down from whatever value
  // it already had, and only the *next* cycle picks up the new interval —
  // which looks like the reminder fired way too early for the number shown.
  // Only applies when the active countdown is actually a main-interval one,
  // not a snooze in progress.
  useEffect(() => {
    if (appState === STATES.IDLE_COUNTING && countdownSourceRef.current === 'interval') {
      setRemainingSeconds(settings.reminderIntervalMinutes * 60);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings.reminderIntervalMinutes]);

  // Same idea, but for the snooze duration: if you change it while a snooze
  // is actively counting down, that countdown should reflect the new value
  // right away instead of waiting for the next time you click Snooze.
  useEffect(() => {
    if (appState === STATES.IDLE_COUNTING && countdownSourceRef.current === 'snooze') {
      setRemainingSeconds(settings.snoozeMinutes * 60);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings.snoozeMinutes]);

  // Load persistent settings from Electron backend on launch
  useEffect(() => {
    async function loadBackendSettings() {
      try {
        const backendSettings = await nativeAPI.getSettings();
        if (backendSettings) {
          setSettings((prev) => ({ ...prev, ...backendSettings }));
          if (backendSettings.stats) setStats(backendSettings.stats);
          if (backendSettings.firstLaunch) {
            setIsOnboardingOpen(true);
          }
        }
      } catch (e) {}
    }
    loadBackendSettings();
  }, []);

  // Sound settings sync
  useEffect(() => {
    soundSynth.setSettings(settings.enableSound, settings.volume);
  }, [settings.enableSound, settings.volume]);

  // Persist settings handler
  const handleUpdateSettings = (updates) => {
    setSettings((prev) => {
      const updated = { ...prev, ...updates };
      localStorage.setItem('silly_cat_break_settings', JSON.stringify(updated));
      nativeAPI.saveSettings(updated);
      return updated;
    });
  };

  // Persist stats handler
  const updateStats = useCallback((drinkDelta = 0, reminderDelta = 0) => {
    setStats((prev) => {
      const today = new Date().toDateString();
      const updated = {
        drinksToday: Math.max(0, prev.drinksToday + drinkDelta),
        remindersToday: Math.max(0, prev.remindersToday + reminderDelta),
        streakDays: prev.streakDays,
        lastDate: today,
      };
      handleUpdateSettings({ stats: updated });
      return updated;
    });
  }, []);

  const handleResetStats = () => {
    const fresh = {
      drinksToday: 0,
      remindersToday: 0,
      streakDays: 1,
      lastDate: new Date().toDateString(),
    };
    setStats(fresh);
    handleUpdateSettings({ stats: fresh });
  };

  // Get next asset from shuffled queue (guarantees variety and no repeats)
  const getNextAsset = useCallback((forcedAssetId = null) => {
    if (forcedAssetId) {
      const found = CAT_ASSETS.find((a) => a.id === forcedAssetId);
      if (found) return found;
    }
    if (assetQueueRef.current.length === 0) {
      assetQueueRef.current = shuffleAssets(CAT_ASSETS, lastAssetIdRef.current);
    }
    const next = assetQueueRef.current.shift();
    lastAssetIdRef.current = next.id;
    return next;
  }, []);

  // Trigger cat appearance
  const triggerReminder = useCallback(
    (forcedAssetId = null) => {
      if (appState !== STATES.IDLE_COUNTING) return;

      const chosenAsset = getNextAsset(forcedAssetId);
      setCurrentAsset(chosenAsset);

      // Choose quote based on snooze history and asset
      let quote;
      if (snoozeCountRef.current >= 2) {
        quote = SNOOZE_REPEAT_QUOTES[Math.floor(Math.random() * SNOOZE_REPEAT_QUOTES.length)];
      } else {
        const quotes = chosenAsset.quotes || ["Get up. Stretch those legs."];
        quote = quotes[Math.floor(Math.random() * quotes.length)];
      }
      setCurrentQuote(quote);
      setReactionText(null);
      setReactionType(null);

      // Sound design for entrance
      soundSynth.playReminder(settings.customSounds?.reminder?.data);

      setAppState(STATES.ENTRANCE);
      updateStats(0, 1);

      // Entrance animation duration before speech bubble pops
      const entranceDurations = {
        'ceiling-hang': 1200,
        'side-climb': 1600,
        'full-stretch': 1100,
      };
      const duration = entranceDurations[chosenAsset.id] || 1200;

      setTimeout(() => {
        setAppState(STATES.REMINDER_VISIBLE);
        soundSynth.playBubblePop();
      }, duration);
    },
    [appState, getNextAsset, updateStats, settings.customSounds]
  );

  // Tauri backend / tray event listeners
  useEffect(() => {
    const unlistenPromises = [
      nativeAPI.onTriggerReminder((forcedId) => triggerReminder(forcedId)),
      nativeAPI.onOpenSettings(() => setIsSettingsOpen(true)),
      nativeAPI.onDrinkWater(() => handleDrink()),
      nativeAPI.onSnoozeReminder(() => handleSnooze()),
      nativeAPI.onIdleStatus((idleSec) => setIdleSeconds(idleSec)),
      nativeAPI.onTogglePause((paused) => setIsPaused(paused)),
      nativeAPI.onPowerSuspend(() => setIsPaused(true)),
      nativeAPI.onPowerResume(() => setIsPaused(false)),
    ];
    return () => {
      unlistenPromises.forEach((p) => p.then((unlisten) => unlisten()));
    };
  }, [triggerReminder]);

  // Active Timer Tick Loop
  useEffect(() => {
    if (appState !== STATES.IDLE_COUNTING || isPaused) return;

    const interval = setInterval(() => {
      if (settings.pauseWhenIdle && idleSeconds > 60) {
        return;
      }

      setRemainingSeconds((prev) => {
        if (prev <= 1) {
          triggerReminder();
          countdownSourceRef.current = 'interval';
          return settings.reminderIntervalMinutes * 60;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(interval);
  }, [
    appState,
    isPaused,
    idleSeconds,
    settings.pauseWhenIdle,
    settings.reminderIntervalMinutes,
    triggerReminder,
  ]);

  // "I GOT UP" Action — cat gives a quick happy reaction, then settles into
  // a paused "waiting" pose until the user confirms they're back at the desk.
  const handleDrink = () => {
    if (appState !== STATES.REMINDER_VISIBLE) return;

    setAppState(STATES.ACTION_REACTING);
    setReactionType('gotup');
    setReactionText(currentAsset.drinkReaction || "That's the idea. Nice and loose now.");

    soundSynth.playDrinkSuccess(settings.customSounds?.drink?.data);
    try {
      confetti({
        particleCount: 50,
        spread: 60,
        origin: { x: 0.82, y: 0.4 },
        colors: ['#0f172a', '#475569', '#94a3b8', '#ffffff'],
      });
    } catch {}

    updateStats(1, 0);
    snoozeCountRef.current = 0;

    // No exit here — the cat stays put and switches to a waiting pose.
    // The main timer is already paused, since it only runs in IDLE_COUNTING.
    setTimeout(() => {
      setCurrentQuote(currentAsset.awayMessage || "Take your time, I'll be here.");
      setReactionText(null);
      setReactionType(null);
      setAppState(STATES.WAITING);
    }, 1300);
  };

  // "I'M BACK" Action — only available from the WAITING pose. This is what
  // actually restarts the countdown, from the full interval, not a timer
  // that was silently ticking down in the background.
  const handleImBack = () => {
    if (appState !== STATES.WAITING) return;

    setAppState(STATES.ACTION_REACTING);
    setReactionType('back');
    setReactionText(currentAsset.backReaction || "Welcome back. Let's get to it.");

    soundSynth.playBubblePop();

    // Directional Exit matching asset's entrance
    setTimeout(() => {
      setAppState(STATES.EXIT);
      soundSynth.playWebShoot();

      setTimeout(() => {
        setAppState(STATES.IDLE_COUNTING);
        countdownSourceRef.current = 'interval';
        setRemainingSeconds(settings.reminderIntervalMinutes * 60);
      }, 750);
    }, 1300);
  };

  // "Snooze" Action
  const handleSnooze = () => {
    if (appState !== STATES.REMINDER_VISIBLE) return;

    setAppState(STATES.ACTION_REACTING);
    setReactionType('snooze');
    const snoozeMins = settings.snoozeMinutes;
    setReactionText(
      currentAsset.snoozeReaction
        ? currentAsset.snoozeReaction(snoozeMins)
        : `Alright, ${snoozeMins} minute${snoozeMins === 1 ? '' : 's'}. Don't forget though.`
    );

    soundSynth.playSnooze(settings.customSounds?.snooze?.data);
    snoozeCountRef.current += 1;

    // Directional Exit matching asset's entrance
    setTimeout(() => {
      setAppState(STATES.EXIT);
      soundSynth.playWebShoot();

      setTimeout(() => {
        setAppState(STATES.IDLE_COUNTING);
        countdownSourceRef.current = 'snooze';
        setRemainingSeconds(settings.snoozeMinutes * 60);
      }, 750);
    }, 1300);
  };

  // Instant Test Trigger from Settings Modal
  const handleTriggerTestEntrance = (assetId) => {
    setIsSettingsOpen(false);
    setAppState(STATES.IDLE_COUNTING);
    setTimeout(() => {
      triggerReminder(assetId);
    }, 150);
  };

  const isAnyModalOpen = isSettingsOpen || isOnboardingOpen;

  // Click-through strategy:
  // WS_EX_TRANSPARENT (what setIgnoreCursorEvents(true) sets on Windows) is a
  // Win32 window-level flag — it cannot be overridden per CSS element, and there
  // is no "forward" option in Tauri 2's JS or Rust API for this call.
  // The only correct approach is state-driven toggling:
  //   - IDLE_COUNTING + no modal open → window is fully click-through (cat hidden, user sees desktop)
  //   - any other state → window receives clicks (cat or modal visible, needs interaction)
  // CSS pointer-events: none on .overlay-viewport still handles the transparent
  // background within the webview when the window IS interactive.
  const isWindowIdle = appState === STATES.IDLE_COUNTING && !isAnyModalOpen;
  useEffect(() => {
    nativeAPI.setIgnoreMouseEvents(isWindowIdle);
  }, [isWindowIdle]);

  // These handlers are kept as stubs so JSX call sites need no changes.
  const handleMouseEnterInteractive = () => {};
  const handleMouseLeaveInteractive = () => {};

  // On launch, just start the working countdown — don't pop the cat up
  // immediately. This matters most for auto-start-on-login: the app should
  // come up quietly in IDLE_COUNTING with the full interval running, not
  // drop you straight into a break/waiting state before you've worked at all.

  const isVisible = appState !== STATES.IDLE_COUNTING;

  // Format countdown
  const formatCountdown = (totalSeconds) => {
    if (totalSeconds <= 0) return '00:00';
    const m = Math.floor(totalSeconds / 60);
    const s = totalSeconds % 60;
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  // Dynamic animation class based on state and asset
  const getAnimationClass = () => {
    if (appState === STATES.EXIT) {
      return currentAsset.exitClass || 'exit-top-drop';
    }
    if (appState === STATES.ENTRANCE) {
      return currentAsset.entranceClass || 'anim-top-drop';
    }
    return '';
  };

  return (
    <div className="overlay-viewport relative select-none">
      {/* Floating Companion Pill with Countdown & Settings */}
      {!isAnyModalOpen && (
        <div
          className="absolute top-3 right-5 interactive transition-all duration-300 z-30"
          onMouseEnter={handleMouseEnterInteractive}
          onMouseLeave={handleMouseLeaveInteractive}
        >
          <div className="flex items-center justify-center w-9 h-9 rounded-full bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border border-slate-300/40 shadow-lg shadow-black/10 hover:shadow-black/20 hover:scale-105 transition-all text-slate-700 dark:text-slate-200">
            <button
              onClick={() => triggerReminder()}
              title={
                appState === STATES.WAITING
                  ? 'On a break — click to bring the cat back up'
                  : isPaused
                  ? 'Reminders paused'
                  : `Next break in ${formatCountdown(remainingSeconds)} — click to bring up the cat now`
              }
              className="flex items-center justify-center w-full h-full hover:text-slate-900 dark:hover:text-white transition-colors"
            >
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                <path d="M4.5 9.5 L7 4 L9.8 8.6" />
                <path d="M19.5 9.5 L17 4 L14.2 8.6" />
                <circle cx="12" cy="13.2" r="7.1" />
                <circle cx="9.2" cy="12.6" r="0.9" fill="currentColor" stroke="none" />
                <circle cx="14.8" cy="12.6" r="0.9" fill="currentColor" stroke="none" />
                <path d="M9.2 16.1 Q12 17.6 14.8 16.1" />
              </svg>
            </button>
          </div>
        </div>
      )}

      {/* Cat Character & Speech Bubble Overlay */}
      {isVisible && (
        <div
          className={`absolute flex transition-all duration-200 z-40 ${
            currentAsset.bubble.placement === 'left' ? 'flex-row-reverse items-center gap-3' :
            currentAsset.bubble.placement === 'right' ? 'flex-row items-center gap-3' :
            currentAsset.containerClasses
          } ${getAnimationClass()}`}
          style={{
            transformOrigin: currentAsset.naturalPose === 'vertical-hang' ? 'top center' : 'center center',
          }}
        >
          {/* Cat Character */}
          <div
            className={`relative z-20 flex justify-center interactive cursor-pointer ${
              appState === STATES.REMINDER_VISIBLE || appState === STATES.WAITING
                ? (currentAsset.idleMotionClass || 'animate-breathe')
                : ''
            }`}
            onMouseEnter={handleMouseEnterInteractive}
            onMouseLeave={handleMouseLeaveInteractive}
          >
            <CatCharacter
              asset={currentAsset}
              scale={settings.scale}
              isReacting={appState === STATES.ACTION_REACTING}
              reactionType={reactionType}
              isWaiting={appState === STATES.WAITING}
              onClick={() => soundSynth.playWaterDrop()}
            />
          </div>

          {/* Adaptive Speech Bubble */}
          {(appState === STATES.REMINDER_VISIBLE ||
            appState === STATES.ACTION_REACTING ||
            appState === STATES.WAITING) && (
            <div
              className="relative z-30 flex justify-center interactive"
              onMouseEnter={handleMouseEnterInteractive}
              onMouseLeave={handleMouseLeaveInteractive}
            >
              <SpeechBubble
                quote={currentQuote}
                reactionText={reactionText}
                isReacting={appState === STATES.ACTION_REACTING}
                isWaiting={appState === STATES.WAITING}
                onDrink={handleDrink}
                onSnooze={handleSnooze}
                onImBack={handleImBack}
                onOpenSettings={() => setIsSettingsOpen(true)}
                snoozeDuration={settings.snoozeMinutes}
                isDarkMode={settings.isDarkMode}
                placement={currentAsset.bubble.placement}
                pointerDirection={currentAsset.bubble.pointerDirection}
              />
            </div>
          )}
        </div>
      )}

      {/* Settings & Stats Modal */}
      <div
        onMouseEnter={handleMouseEnterInteractive}
        onMouseLeave={handleMouseLeaveInteractive}
      >
        <SettingsModal
          isOpen={isSettingsOpen}
          onClose={() => setIsSettingsOpen(false)}
          settings={settings}
          onUpdateSettings={handleUpdateSettings}
          stats={stats}
          onResetStats={handleResetStats}
          onTriggerTestEntrance={handleTriggerTestEntrance}
          nextReminderInSeconds={remainingSeconds}
          idleSeconds={idleSeconds}
        />

        <OnboardingModal
          isOpen={isOnboardingOpen}
          initialSettings={settings}
          onComplete={(onboardingUpdates) => {
            setIsOnboardingOpen(false);
            handleUpdateSettings({ ...onboardingUpdates, firstLaunch: false });
          }}
        />
      </div>
    </div>
  );
}
