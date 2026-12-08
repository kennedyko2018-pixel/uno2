import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { UserSettings } from '@/types/settings';

interface SettingsStore extends UserSettings {
  updateAudio: (partial: Partial<UserSettings['audio']>) => void;
  updateGraphics: (partial: Partial<UserSettings['graphics']>) => void;
  updateGameplay: (partial: Partial<UserSettings['gameplay']>) => void;
  updateAccessibility: (partial: Partial<UserSettings['accessibility']>) => void;
  toggleMute: () => void;
  resetDefaults: () => void;
}

const DEFAULT_SETTINGS: UserSettings = {
  audio: {
    masterVolume: 0.8,
    musicVolume: 0.45,
    sfxVolume: 0.85,
    voiceVolume: 0.9,
    muted: false,
  },
  graphics: {
    quality: 'high',
    dynamicShadows: true,
    tableReflections: true,
    performanceMode: false,
    dynamicCamera: true,
  },
  gameplay: {
    botSpeed: 'realistic',
    turnTimer: 20,
    autoSortHand: true,
    playConfirmation: 'single_click',
    highlightPlayableCards: true,
  },
  accessibility: {
    colorblindMode: false,
  },
};

export const useSettingsStore = create<SettingsStore>()(
  persist(
    (set) => ({
      ...DEFAULT_SETTINGS,
      updateAudio: (partial) =>
        set((s) => ({ audio: { ...s.audio, ...partial } })),
      updateGraphics: (partial) =>
        set((s) => ({ graphics: { ...s.graphics, ...partial } })),
      updateGameplay: (partial) =>
        set((s) => ({ gameplay: { ...s.gameplay, ...partial } })),
      updateAccessibility: (partial) =>
        set((s) => ({ accessibility: { ...s.accessibility, ...partial } })),
      toggleMute: () =>
        set((s) => ({ audio: { ...s.audio, muted: !s.audio.muted } })),
      resetDefaults: () => set(DEFAULT_SETTINGS),
    }),
    { name: 'kuno-settings-v1' }
  )
);
