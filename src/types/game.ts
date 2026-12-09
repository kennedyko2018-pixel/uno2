export type CardColor = 'red' | 'blue' | 'green' | 'yellow';
export type WildColor = CardColor | 'wild';

export type ClassicCardValue =
  | '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9'
  | 'skip'
  | 'reverse'
  | 'draw2'
  | 'wild'
  | 'wild4';

export type KunoExclusiveValue =
  | 'wild_sniper'
  | 'k_shield'
  | 'mass_discard';

export type CardValue = ClassicCardValue | KunoExclusiveValue;

export interface Card {
  id: string;
  color: WildColor;
  value: CardValue;
  discardRotation?: number;
}

export type BotDifficulty = 'casual' | 'strategic' | 'master';
export type BotPersonality = 'calm' | 'aggressive' | 'trickster' | 'analytical';

export type CharacterAnimationState =
  | 'idle'
  | 'thinking'
  | 'playing'
  | 'drawing'
  | 'angry'
  | 'celebrating';

export type AvatarHairStyle = 'fade' | 'ponytail' | 'curly' | 'spiky' | 'bob';
export type AvatarOutfitStyle = 'hoodie' | 'bomber' | 'tee';

export interface AvatarConfig {
  id: string;
  name: string;
  primaryColor: string;
  accentColor: string;
  accessory: 'none' | 'visor' | 'headphones' | 'cap' | 'glasses';
  skinTone?: string;
  hairStyle?: AvatarHairStyle;
  hairColor?: string;
  eyeColor?: string;
  outfit?: AvatarOutfitStyle;
}

export interface Player {
  id: string;
  name: string;
  seatIndex: 0 | 1 | 2 | 3;
  isBot: boolean;
  difficulty?: BotDifficulty;
  personality?: BotPersonality;
  avatar: AvatarConfig;
  photoUrl?: string | null;
  hand: Card[];
  hasCalledKuno: boolean;
  animationState: CharacterAnimationState;
  speechBubble?: string | null;
  knownMissingColors?: CardColor[];
}

export type RulePreset = 'classic' | 'kuno' | 'chaos' | 'custom';
export type TableTheme = 'kpixel_studio' | 'classic_pub' | 'neon_arena';

export interface GameRules {
  preset: RulePreset;
  enableKunoCards: boolean;
  enableSameNumberCombo: boolean;
  enableNineRule: boolean;
  stacking: boolean;
  sevenZero: boolean;
  drawUntilPlayable: boolean;
  maxDrawLimit: number;
  jumpIn: boolean;
  manualKunoCall: boolean;
}

export type GamePhase =
  | 'menu'
  | 'dealing'
  | 'playing'
  | 'choosing_color'
  | 'choosing_target'
  | 'nine_challenge'
  | 'animating'
  | 'round_over';

export type PlayDirection = 1 | -1;

export interface FlyingCardAnimation {
  id: string;
  card: Card;
  fromSeat: number | 'deck';
  toSeat: number | 'discard';
  startedAt: number;
  durationMs: number;
}

export interface NineChallengeState {
  id: string;
  nineCount: number;
  posX: number;
  posY: number;
  pressedPlayerIds: string[];
  loserId: string | null;
  nextTurnIndexAfter: number;
}

export interface ActionLogEntry {
  id: string;
  message: string;
  timestamp: number;
  highlightColor?: CardColor | 'orange';
}

export interface GameStateSnapshot {
  phase: GamePhase;
  players: Player[];
  currentTurnIndex: number;
  direction: PlayDirection;
  drawPile: Card[];
  discardPile: Card[];
  activeColor: CardColor;
  pendingDrawCount: number;
  selectedCardIds: string[];
  pendingWildCards: Card[] | null;
  pendingTargetCards: Card[] | null;
  pendingTargetAction: 'swap_hand' | 'sniper_draw4' | null;
  nineChallenge: NineChallengeState | null;
  lastActionBy: string | null;
  winnerId: string | null;
  rules: GameRules;
  tableTheme: TableTheme;
  flyingCards: FlyingCardAnimation[];
  cameraShakeIntensity: number;
  actionLog: ActionLogEntry[];
}
