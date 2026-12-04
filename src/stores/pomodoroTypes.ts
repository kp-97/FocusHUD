export type PomodoroMode = "focus" | "short_break" | "long_break";

export interface DailyStats {
  date: string;
  completedPomodoros: number;
  totalFocusMinutes: number;
  focusSecondsElapsed?: number;
}

export interface PomodoroState {
  mode: PomodoroMode;
  cycle: number;
  totalCycles: number;
  focusMinutes: number;
  shortBreakMinutes: number;
  longBreakMinutes: number;
  totalSeconds: number;
  timeLeft: number;
  isRunning: boolean;
  dailyStats: DailyStats;
}

export type PomodoroSyncActionType =
  | "START"
  | "PAUSE"
  | "STOP"
  | "TICK"
  | "COMPLETE"
  | "SWITCH_MODE"
  | "RESET"
  | "SKIP_PHASE"
  | "ADJUST"
  | "SETTINGS_CHANGE"
  | "STATS_UPDATE"
  | "REQUEST_SYNC";

export interface PomodoroSyncPayload {
  type: PomodoroSyncActionType;
  state: PomodoroState;
  senderId: string;
  timestamp: number;
}
