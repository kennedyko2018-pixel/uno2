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
  | 'wild_sniper'   // +4 Direcionado: escolhe qualquer jogador
  | 'k_shield'      // Escudo/Reflexo: devolve +2, +4 ou Bloqueio
  | 'mass_discard'; // Descarte em Massa: descarta todas da mesma cor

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

export interface AvatarConfig {
  id: string;
  name: string;
  primaryColor: string;
  accentColor: string;
  accessory: 'none' | 'visor' | 'headphones' | 'cap' | 'glasses';
}

export interface Player {
  id: string;
  name: string;
  seatIndex: 0 | 1 | 2 | 3;
  isBot: boolean;
  difficulty?: BotDifficulty;
  personality?: BotPersonality;
  avatar: AvatarConfig;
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
  enableSameNumberCombo: boolean; // Jogar várias cartas do mesmo número juntas
  enableNineRule: boolean;        // Botão aleatório no 9: último come +1 por cada 9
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
  | 'choosing_combo'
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
  nineCount: number; // Quantidade de 9 jogados (cartas que o último vai comer)
  posX: number;      // Posição horizontal aleatória (%)
  posY: number;      // Posição vertical aleatória (%)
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
  pendingWildCard: Card | null;
  pendingComboCard: Card | null;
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
