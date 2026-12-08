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
  /** Rotação visual aleatória (em radianos) ao cair na pilha de descarte */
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
  seatIndex: 0 | 1 | 2 | 3; // 0 é sempre o jogador local na câmera em 1ª pessoa
  isBot: boolean;
  difficulty?: BotDifficulty;
  personality?: BotPersonality;
  avatar: AvatarConfig;
  hand: Card[];
  hasCalledKuno: boolean;
  animationState: CharacterAnimationState;
  speechBubble?: string | null;
  /** Memória da IA: cores que o jogador comprou recentemente */
  knownMissingColors?: CardColor[];
}

export type RulePreset = 'classic' | 'kuno' | 'chaos' | 'custom';
export type TableTheme = 'kpixel_studio' | 'classic_pub' | 'neon_arena';

export interface GameRules {
  preset: RulePreset;
  enableKunoCards: boolean;
  stacking: boolean;          // Empilhar +2 em +2 e +4 em +4
  sevenZero: boolean;         // 7 troca mão, 0 rotaciona mãos
  drawUntilPlayable: boolean; // Comprar até achar jogável
  maxDrawLimit: number;       // Limite para evitar loops infinitos (ex: 5)
  jumpIn: boolean;            // Corte fora do turno com carta idêntica
  manualKunoCall: boolean;    // Exige apertar botão K-UNO ao ficar com 1 carta
}

export type GamePhase =
  | 'menu'
  | 'dealing'
  | 'playing'
  | 'choosing_color'     // Jogador local escolhendo cor de Coringa
  | 'choosing_target'    // Jogador local escolhendo alvo (7 ou Sniper +4)
  | 'animating'          // Bloqueia inputs enquanto carta voa / efeito roda
  | 'round_over';

export type PlayDirection = 1 | -1; // 1 = Horário, -1 = Anti-horário

export interface FlyingCardAnimation {
  id: string;
  card: Card;
  fromSeat: number | 'deck';
  toSeat: number | 'discard';
  startedAt: number;
  durationMs: number;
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
  pendingDrawCount: number; // Acúmulo de +2/+4 (Stacking)
  pendingWildCard: Card | null;
  pendingTargetAction: 'swap_hand' | 'sniper_draw4' | null;
  lastActionBy: string | null;
  winnerId: string | null;
  rules: GameRules;
  tableTheme: TableTheme;
  flyingCards: FlyingCardAnimation[];
  cameraShakeIntensity: number;
  actionLog: ActionLogEntry[];
}
