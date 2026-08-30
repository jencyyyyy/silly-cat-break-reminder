import React, { useState } from 'react';
import { Cat, Check, Clock, Power, X } from 'lucide-react';

export default function OnboardingModal({ isOpen, onComplete, initialSettings }) {
  const [intervalMin, setIntervalMin] = useState(initialSettings?.reminderIntervalMinutes || 25);
  const [startWithWindows, setStartWithWindows] = useState(initialSettings?.startWithWindows ?? true);

  if (!isOpen) return null;

  const handleGetStarted = (e) => {
    if (e) e.stopPropagation();
    onComplete({
      reminderIntervalMinutes: intervalMin,
      startWithWindows,
      firstLaunch: false,
    });
  };

  const handleMouseEnter = () => {
    if (window.electronAPI?.setIgnoreMouseEvents) {
      window.electronAPI.setIgnoreMouseEvents(false);
    }
  };

  return (
    <div
      className="modal-backdrop interactive pointer-events-auto"
      onMouseEnter={handleMouseEnter}
      onClick={handleGetStarted}
    >
      <div
        className="modal-card interactive pointer-events-auto"
        style={{ width: '480px', padding: '0' }}
        onClick={(e) => e.stopPropagation()}
        onMouseEnter={handleMouseEnter}
      >
        {/* Header */}
        <div className="modal-header">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-slate-900 flex items-center justify-center text-white shadow-md shadow-slate-900/30 shrink-0">
              <Cat className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-black text-slate-900 tracking-tight">
                Welcome!
              </h2>
              <p className="text-xs text-slate-500 font-medium">I'm your silly cat break reminder.</p>
            </div>
          </div>

          <button
            onClick={handleGetStarted}
            className="btn-close"
            title="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="modal-body">
          <p className="text-xs text-slate-600 leading-relaxed">
            I'll pop up across your screen while you work to remind you to get up, stretch, and step away from the screen.
          </p>

          {/* Interval Setting Box */}
          <div className="setting-box">
            <div className="setting-box-row">
              <span className="setting-title flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-slate-700" />
                <span>Get-up reminder interval:</span>
              </span>
              <span className="setting-value">{intervalMin} min</span>
            </div>
            <input
              type="range"
              min="10"
              max="60"
              step="5"
              value={intervalMin}
              onChange={(e) => setIntervalMin(Number(e.target.value))}
              className="w-full cursor-pointer"
            />
          </div>

          {/* Auto-Start Box */}
          <div className="setting-box">
            <div className="setting-box-row">
              <div>
                <span className="setting-title flex items-center gap-1.5">
                  <Power className="w-3.5 h-3.5 text-slate-700" />
                  <span>Start automatically with Windows</span>
                </span>
                <p className="setting-desc">Runs quietly in your system tray when you log in.</p>
              </div>
              <input
                type="checkbox"
                checked={startWithWindows}
                onChange={(e) => setStartWithWindows(e.target.checked)}
              />
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="modal-footer">
          <button
            onClick={handleGetStarted}
            className="btn-primary w-full"
            style={{ padding: '12px 20px', fontSize: '14px' }}
          >
            <Check className="w-4 h-4 stroke-[3]" />
            <span>Get Started</span>
          </button>
        </div>
      </div>
    </div>
  );
}
