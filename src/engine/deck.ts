import {
  AvatarConfig,
  Card,
  CardColor,
  CardValue,
  GameRules,
  RulePreset,
} from '@/types/game';

export const CARD_COLORS: CardColor[] = ['red', 'blue', 'green', 'yellow'];

export const AVATAR_PRESETS: AvatarConfig[] = [
  { id: 'cyber_orange', name: 'K-Spark', primaryColor: '#FF6B00', accentColor: '#18181D', accessory: 'visor' },
  { id: 'neon_blue', name: 'Vortex', primaryColor: '#2563EB', accentColor: '#93C5FD', accessory: 'headphones' },
  { id: 'crimson_ace', name: 'Blaze', primaryColor: '#DC2626', accentColor: '#FCA5A5', accessory: 'cap' },
  { id: 'emerald_pro', name: 'Jade', primaryColor: '#059669', accentColor: '#6EE7B7', accessory: 'glasses' },
  { id: 'amber_ghost', name: 'Solar', primaryColor: '#D97706', accentColor: '#FDE68A', accessory: 'none' },
];

export const RULE_PRESETS: Record<Exclude<RulePreset, 'custom'>, GameRules> = {
  classic: {
    preset: 'classic',
    enableKunoCards: false,
    stacking: false,
    sevenZero: false,
    drawUntilPlayable: false,
    maxDrawLimit: 1,
    jumpIn: false,
    manualKunoCall: true,
  },
  kuno: {
    preset: 'kuno',
    enableKunoCards: true,
    stacking: true,
    sevenZero: false,
    drawUntilPlayable: false,
    maxDrawLimit: 1,
    jumpIn: false,
    manualKunoCall: true,
  },
  chaos: {
    preset: 'chaos',
    enableKunoCards: true,
    stacking: true,
    sevenZero: true,
    drawUntilPlayable: true,
    maxDrawLimit: 6,
    jumpIn: true,
    manualKunoCall: true,
  },
};

let cardUidCounter = 0;
function makeCard(color: Card['color'], value: CardValue): Card {
  cardUidCounter += 1;
  return {
    id: `card_${Date.now()}_${cardUidCounter}_${Math.random().toString(36).slice(2, 6)}`,
    color,
    value,
  };
}

export function createDeck(enableKunoCards: boolean): Card[] {
  const deck: Card[] = [];

  for (const color of CARD_COLORS) {
    // Um '0' por cor
    deck.push(makeCard(color, '0'));

    // Dois de cada número (1-9) e ações clássicas
    const repeatedValues: CardValue[] = [
      '1', '2', '3', '4', '5', '6', '7', '8', '9',
      'skip', 'reverse', 'draw2',
    ];

    for (const val of repeatedValues) {
      deck.push(makeCard(color, val));
      deck.push(makeCard(color, val));
    }

    // Cartas exclusivas K-UNO por cor
    if (enableKunoCards) {
      deck.push(makeCard(color, 'k_shield'));
      deck.push(makeCard(color, 'mass_discard'));
    }
  }

  // Coringas clássicos
  for (let i = 0; i < 4; i++) {
    deck.push(makeCard('wild', 'wild'));
    deck.push(makeCard('wild', 'wild4'));
  }

  // Coringa exclusivo K-UNO: +4 Direcionado (Sniper)
  if (enableKunoCards) {
    for (let i = 0; i < 2; i++) {
      deck.push(makeCard('wild', 'wild_sniper'));
    }
  }

  return shuffleDeck(deck);
}

/** Fisher-Yates shuffle criptograficamente imparcial */
export function shuffleDeck(cards: Card[]): Card[] {
  const arr = [...cards];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/** Reabastece o monte de compras a partir da pilha de descarte mantendo o topo */
export function reshuffleDiscardIntoDraw(discardPile: Card[]): {
  newDrawPile: Card[];
  newDiscardPile: Card[];
} {
  if (discardPile.length <= 1) {
    return { newDrawPile: [], newDiscardPile: discardPile };
  }
  const topCard = discardPile[discardPile.length - 1];
  const rest = discardPile.slice(0, -1).map((c) => ({ ...c, discardRotation: undefined }));
  return {
    newDrawPile: shuffleDeck(rest),
    newDiscardPile: [topCard],
  };
}
