export type GraphicsQuality = 'low' | 'medium' | 'high';
export type BotSpeed = 'calm' | 'realistic' | 'dynamic';
export type TurnTimerOption = 0 | 15 | 20 | 30;
export type PlayConfirmationMode = 'single_click' | 'double_click';

export interface AudioSettings {
  masterVolume: number; // 0 a 1
  musicVolume: number;
  sfxVolume: number;
  voiceVolume: number;
  muted: boolean;
}

export interface GraphicsSettings {
  quality: GraphicsQuality;
  dynamicShadows: boolean;
  tableReflections: boolean;
  performanceMode: boolean;
  dynamicCamera: boolean;
}

export interface GameplaySettings {
  botSpeed: BotSpeed;
  turnTimer: TurnTimerOption;
  autoSortHand: boolean;
  playConfirmation: PlayConfirmationMode;
  highlightPlayableCards: boolean;
}

export interface AccessibilitySettings {
  colorblindMode: boolean; // Exibe círculo, triângulo, quadrado, estrela nos cantos
}

export interface UserSettings {
  audio: AudioSettings;
  graphics: GraphicsSettings;
  gameplay: GameplaySettings;
  accessibility: AccessibilitySettings;
}

export interface PlayerProfile {
  name: string;
  avatarId: string;
  stats: {
    gamesPlayed: number;
    wins: number;
    currentStreak: number;
    bestStreak: number;
    cardsPlayed: number;
  };
}
