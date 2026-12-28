export interface UserSettings {
  autoPlayVoice: boolean;
  quizLength: 3 | 5;
  dataSaver: boolean;
  easyReadingFont: boolean;
  showCitations: boolean;
  kidMode: boolean;
  voiceSpeed: number;
  showDevTools: boolean;
}

export const SETTINGS_STORAGE_KEY = "sutradhar_settings_v1";

export const DEFAULT_USER_SETTINGS: UserSettings = {
  autoPlayVoice: true,
  quizLength: 3,
  dataSaver: false,
  easyReadingFont: false,
  showCitations: true,
  kidMode: false,
  voiceSpeed: 1.0,
  showDevTools: false,
};

export function clampVoiceSpeed(raw: unknown): number {
  const n = Number(raw);
  if (!Number.isFinite(n)) return 1.0;
  return Math.round(Math.max(0.75, Math.min(1.4, n)) * 20) / 20;
}

export function normalizeUserSettings(raw: Partial<UserSettings> | null | undefined): UserSettings {
  if (!raw || typeof raw !== "object") return { ...DEFAULT_USER_SETTINGS };
  return {
    autoPlayVoice: typeof raw.autoPlayVoice === "boolean" ? raw.autoPlayVoice : true,
    quizLength: raw.quizLength === 5 ? 5 : 3,
    dataSaver: typeof raw.dataSaver === "boolean" ? raw.dataSaver : false,
    easyReadingFont: typeof raw.easyReadingFont === "boolean" ? raw.easyReadingFont : false,
    showCitations: typeof raw.showCitations === "boolean" ? raw.showCitations : true,
    kidMode: typeof raw.kidMode === "boolean" ? raw.kidMode : false,
    voiceSpeed: clampVoiceSpeed(raw.voiceSpeed),
    showDevTools: typeof raw.showDevTools === "boolean" ? raw.showDevTools : false,
  };
}
