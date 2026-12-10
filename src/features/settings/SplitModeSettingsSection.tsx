import React, { useState, useEffect } from "react";
import { Columns2 } from "lucide-react";
import {
  getSplitModeEnabled,
  setSplitModeEnabled,
  getStartupWindowMode,
  setStartupWindowMode,
  subscribeLayoutAction,
  type StartupWindowMode,
} from "../../stores/layoutStore";

interface SplitModeSettingsSectionProps {
  splitModeEnabled?: boolean;
  onSplitModeEnabledChange?: (enabled: boolean) => void;
}

export const SplitModeSettingsSection: React.FC<SplitModeSettingsSectionProps> = ({
  splitModeEnabled: controlledSplitModeEnabled,
  onSplitModeEnabledChange,
}) => {
  const [localSplitModeEnabled, setLocalSplitModeEnabled] = useState<boolean>(() =>
    getSplitModeEnabled()
  );
  const [startupWindowMode, setStartupWindowModeState] = useState<StartupWindowMode>(() =>
    getStartupWindowMode()
  );

  const splitModeEnabled = controlledSplitModeEnabled ?? localSplitModeEnabled;

  useEffect(() => {
    const unsub = subscribeLayoutAction((action) => {
      if (action.type === "SET_SPLIT_MODE_SETTINGS") {
        setLocalSplitModeEnabled(action.splitModeEnabled);
        setStartupWindowModeState(action.startupWindowMode);
      }
    });
    return () => unsub();
  }, []);

  const handleToggleSplitMode = (enabled: boolean) => {
    setLocalSplitModeEnabled(enabled);
    setSplitModeEnabled(enabled);
    onSplitModeEnabledChange?.(enabled);
  };

  const handleChangeStartupWindowMode = (mode: StartupWindowMode) => {
    setStartupWindowModeState(mode);
    setStartupWindowMode(mode);
  };

  return (
    <div
      data-testid="split-mode-settings-section"
      className="bg-cyan-950/40 border border-cyan-500/20 rounded p-3 space-y-3"
    >
      <div className="flex items-center justify-between text-cyan-300 font-bold uppercase tracking-wider">
        <span className="flex items-center gap-1.5">
          <Columns2 className="w-3.5 h-3.5 text-cyan-400" />
          SPLIT MODE (ADVANCED)
        </span>
        <label className="flex items-center gap-1.5 text-[10.5px] text-cyan-300/80 cursor-pointer select-none hover:text-cyan-200">
          <input
            type="checkbox"
            checked={splitModeEnabled}
            onChange={(e) => handleToggleSplitMode(e.target.checked)}
            className="w-3.5 h-3.5 accent-cyan-400 rounded cursor-pointer"
            aria-label="Enable Split Mode"
          />
          ENABLE SPLIT MODE
        </label>
      </div>

      <p className="text-[11px] leading-relaxed text-cyan-200/80">
        Split Mode docks independent left and right HUD panels on the screen edges so external
        desktop apps can run in the center workspace. When disabled, FocusHUD stays in Joint Mode.
      </p>

      {splitModeEnabled && (
        <div
          data-testid="startup-window-mode-selector"
          className="pt-2 border-t border-cyan-500/15 space-y-2"
        >
          <div className="text-[10.5px] font-bold text-cyan-300 uppercase tracking-wider">
            STARTUP WINDOW MODE
          </div>
          <div className="flex flex-col sm:flex-row gap-3">
            <label className="flex items-center gap-2 text-[11px] text-cyan-200 cursor-pointer select-none">
              <input
                type="radio"
                name="startup-window-mode"
                checked={startupWindowMode === "joint"}
                onChange={() => handleChangeStartupWindowMode("joint")}
                className="accent-cyan-400 cursor-pointer"
              />
              <span>Open in Joint Mode</span>
            </label>

            <label className="flex items-center gap-2 text-[11px] text-cyan-200 cursor-pointer select-none">
              <input
                type="radio"
                name="startup-window-mode"
                checked={startupWindowMode === "split"}
                onChange={() => handleChangeStartupWindowMode("split")}
                className="accent-cyan-400 cursor-pointer"
              />
              <span>Open in Split Mode</span>
            </label>
          </div>
        </div>
      )}
    </div>
  );
};
