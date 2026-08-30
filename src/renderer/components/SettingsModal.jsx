import React, { useState } from 'react';
import {
  X,
  Clock,
  Volume2,
  VolumeX,
  RotateCcw,
  Cat,
  Power,
  BarChart3,
  Activity,
  Check,
} from 'lucide-react';
import { CAT_ASSETS } from '../utils/catAssets';

export default function SettingsModal({
  isOpen,
  onClose,
  settings,
  onUpdateSettings,
  stats,
  onResetStats,
  onTriggerTestEntrance,
  nextReminderInSeconds,
  idleSeconds = 0,
}) {
  const [activeTab, setActiveTab] = useState('timers');

  if (!isOpen) return null;

  // Format seconds to mm:ss
  const formatTime = (secs) => {
    if (secs <= 0) return '00:00';
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };


  const tabs = [
    { id: 'timers', label: 'Timers', icon: Clock },
    { id: 'character', label: 'Cat', icon: Cat },
    { id: 'audio', label: 'Audio', icon: Volume2 },
    { id: 'system', label: 'System', icon: Power },
    { id: 'stats', label: 'Stats', icon: BarChart3 },
  ];

  const handleMouseEnter = () => {
    if (window.electronAPI?.setIgnoreMouseEvents) {
      window.electronAPI.setIgnoreMouseEvents(false);
    }
  };

  return (
    <div
      className="modal-backdrop interactive pointer-events-auto"
      onMouseEnter={handleMouseEnter}
      onClick={onClose}
    >
      <div
        className="modal-card interactive pointer-events-auto"
        onClick={(e) => e.stopPropagation()}
        onMouseEnter={handleMouseEnter}
      >
        {/* Header */}
        <div className="modal-header">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-2xl bg-slate-900 flex items-center justify-center text-white shadow-md shadow-slate-900/30">
              <Cat className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-black text-slate-900 tracking-tight">Silly Cat Break Reminder</h2>
              <p className="text-xs text-slate-500 font-medium">Settings & Preferences</p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="btn-close"
            title="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tab Navigation */}
        <div className="modal-tabs">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`modal-tab-btn ${isActive ? 'active' : ''}`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Tab Contents */}
        <div className="modal-body">
          {/* TAB 1: TIMERS */}
          {activeTab === 'timers' && (
            <>
              {/* Next Reminder Status Banner */}
              <div className="setting-box" style={{ backgroundColor: '#f8fafc', borderColor: '#cbd5e1' }}>
                <div className="setting-box-row">
                  <div className="flex items-center gap-2">
                    <Activity className="w-4 h-4 text-slate-700" />
                    <span className="font-bold text-xs text-slate-900">Next Reminder in:</span>
                  </div>
                  <span className="setting-value" style={{ color: '#0f172a' }}>
                    {formatTime(nextReminderInSeconds)}
                  </span>
                </div>
              </div>

              {/* Work Interval */}
              <div className="setting-box">
                <div className="setting-box-row">
                  <span className="setting-title">Get-Up Reminder Interval</span>
                  <span className="setting-value">{settings.reminderIntervalMinutes} min</span>
                </div>
                <input
                  type="range"
                  min="5"
                  max="90"
                  step="5"
                  value={settings.reminderIntervalMinutes}
                  onChange={(e) =>
                    onUpdateSettings({ reminderIntervalMinutes: Number(e.target.value) })
                  }
                  className="w-full cursor-pointer"
                />
                <p className="setting-desc">
                  How often the cat appears to remind you to get up. When you click "I GOT UP", the cat waits (timer paused) until you click "I'M BACK" — then this full interval starts over.
                </p>
              </div>

              {/* Snooze Interval */}
              <div className="setting-box">
                <div className="setting-box-row">
                  <span className="setting-title">Snooze Duration</span>
                  <span className="setting-value">{settings.snoozeMinutes} min</span>
                </div>
                <input
                  type="range"
                  min="1"
                  max="15"
                  step="1"
                  value={settings.snoozeMinutes}
                  onChange={(e) =>
                    onUpdateSettings({ snoozeMinutes: Number(e.target.value) })
                  }
                  className="w-full cursor-pointer"
                />
                <p className="setting-desc">
                  Timer duration when you click "Snooze".
                </p>
              </div>
            </>
          )}

          {/* TAB 2: CAT CHARACTER & ENTRANCES */}
          {activeTab === 'character' && (
            <>
              {/* Character Scale */}
              <div className="setting-box">
                <div className="setting-box-row">
                  <span className="setting-title">Cat Size & Scale</span>
                  <span className="setting-value">{Math.round(settings.scale * 100)}%</span>
                </div>
                <input
                  type="range"
                  min="0.6"
                  max="1.4"
                  step="0.05"
                  value={settings.scale}
                  onChange={(e) => onUpdateSettings({ scale: Number(e.target.value) })}
                  className="w-full cursor-pointer"
                />
              </div>

              {/* Entrance Test Playground */}
              <div className="setting-box">
                <span className="setting-title">Test Cat Entrance Animations:</span>
                <p className="setting-desc">Click any entrance to bring up the cat immediately for testing.</p>

                <div className="grid grid-cols-1 gap-2 mt-2">
                  {CAT_ASSETS.map((asset) => (
                    <div
                      key={asset.id}
                      className="p-2 rounded-xl bg-white border border-slate-200 flex items-center justify-between gap-3 shadow-sm hover:border-slate-400 transition-all"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <img
                          src={asset.src}
                          alt={asset.name}
                          className="cat-thumb"
                          style={{ width: '38px', height: '38px', maxWidth: '38px', maxHeight: '38px', objectFit: 'contain', flexShrink: 0 }}
                        />
                        <span className="text-xs font-semibold text-slate-800 truncate">{asset.name}</span>
                      </div>
                      <button
                        onClick={() => onTriggerTestEntrance(asset.id)}
                        className="btn-primary"
                        style={{ padding: '6px 12px', fontSize: '11px', flexShrink: 0 }}
                      >
                        Test Live
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}

          {/* TAB 3: AUDIO & SOUNDS */}
          {activeTab === 'audio' && (
            <>
              {/* Sound Toggle */}
              <div className="setting-box">
                <div className="setting-box-row">
                  <div className="flex items-center gap-2">
                    {settings.enableSound ? (
                      <Volume2 className="w-4 h-4 text-slate-700" />
                    ) : (
                      <VolumeX className="w-4 h-4 text-slate-400" />
                    )}
                    <span className="setting-title">Enable Sound Effects</span>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.enableSound}
                    onChange={(e) => onUpdateSettings({ enableSound: e.target.checked })}
                  />
                </div>

                {settings.enableSound && (
                  <div className="mt-2 space-y-1">
                    <div className="setting-box-row">
                      <span className="text-xs text-slate-600 font-semibold">Volume</span>
                      <span className="setting-value">{Math.round(settings.volume * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min="0"
                      max="1"
                      step="0.05"
                      value={settings.volume}
                      onChange={(e) => onUpdateSettings({ volume: Number(e.target.value) })}
                      className="w-full cursor-pointer"
                    />
                  </div>
                )}
              </div>
            </>
          )}

          {/* TAB 4: SYSTEM & STARTUP */}
          {activeTab === 'system' && (
            <>
              {/* Start With Windows */}
              <div className="setting-box">
                <div className="setting-box-row">
                  <div>
                    <span className="setting-title">Start automatically with Windows</span>
                    <p className="setting-desc">Runs quietly in your system tray when Windows boots up.</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.startWithWindows}
                    onChange={async (e) => {
                      const checked = e.target.checked;
                      if (window.electronAPI?.setLoginItemSettings) {
                        await window.electronAPI.setLoginItemSettings(checked);
                      }
                      onUpdateSettings({ startWithWindows: checked });
                    }}
                  />
                </div>
              </div>

              {/* Pause When Idle */}
              <div className="setting-box">
                <div className="setting-box-row">
                  <div>
                    <span className="setting-title">Pause timer when away / idle (over 60s)</span>
                    <p className="setting-desc">Pauses countdown while your computer is locked or unattended.</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.pauseWhenIdle}
                    onChange={(e) => onUpdateSettings({ pauseWhenIdle: e.target.checked })}
                  />
                </div>
              </div>
            </>
          )}

          {/* TAB 5: STATS & STREAK */}
          {activeTab === 'stats' && (
            <>
              <div className="grid grid-cols-3 gap-3">
                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 text-center space-y-1">
                  <div className="text-2xl font-black text-slate-900">
                    {stats?.drinksToday || 0}
                  </div>
                  <div className="text-xs font-bold text-slate-700">Breaks Taken Today</div>
                </div>

                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 text-center space-y-1">
                  <div className="text-2xl font-black text-slate-900">
                    {stats?.remindersToday || 0}
                  </div>
                  <div className="text-xs font-bold text-slate-700">Reminders</div>
                </div>

                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 text-center space-y-1">
                  <div className="text-2xl font-black text-slate-900">
                    {stats?.streakDays || 1}
                  </div>
                  <div className="text-xs font-bold text-slate-700">Day Streak</div>
                </div>
              </div>

              <div className="pt-2 flex justify-end">
                <button
                  onClick={onResetStats}
                  className="btn-secondary"
                >
                  <RotateCcw className="w-3.5 h-3.5 text-slate-500" />
                  <span>Reset Today's Stats</span>
                </button>
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="modal-footer">
          <button
            onClick={onClose}
            className="btn-primary"
          >
            <Check className="w-4 h-4 stroke-[3]" />
            <span>Done</span>
          </button>
        </div>
      </div>
    </div>
  );
}
