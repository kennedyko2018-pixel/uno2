import { Card, CardColor, CardValue, GameRules } from '@/types/game';

const COLOR_ORDER: Record<Card['color'], number> = {
  red: 0,
  blue: 1,
  green: 2,
  yellow: 3,
  wild: 4,
};

const VALUE_ORDER: Record<CardValue, number> = {
  '0': 0, '1': 1, '2': 2, '3': 3, '4': 4,
  '5': 5, '6': 6, '7': 7, '8': 8, '9': 9,
  skip: 10,
  reverse: 11,
  draw2: 12,
  k_shield: 13,
  mass_discard: 14,
  wild: 15,
  wild4: 16,
  wild_sniper: 17,
};

const NUMBER_VALUES = new Set<CardValue>(['0', '1', '2', '3', '4', '5', '6', '7', '8', '9']);

export function isNumberCard(value: CardValue): boolean {
  return NUMBER_VALUES.has(value);
}

export function sortHand(hand: Card[]): Card[] {
  return [...hand].sort((a, b) => {
    if (COLOR_ORDER[a.color] !== COLOR_ORDER[b.color]) {
      return COLOR_ORDER[a.color] - COLOR_ORDER[b.color];
    }
    return VALUE_ORDER[a.value] - VALUE_ORDER[b.value];
  });
}

export function isCardPlayable(
  card: Card,
  topDiscard: Card,
  activeColor: CardColor,
  pendingDrawCount: number,
  rules: GameRules
): boolean {
  if (pendingDrawCount > 0) {
    if (rules.enableKunoCards && card.value === 'k_shield') {
      return true;
    }
    if (!rules.stacking) {
      return false;
    }
    if (topDiscard.value === 'draw2' && card.value === 'draw2') {
      return true;
    }
    if (
      (topDiscard.value === 'wild4' || topDiscard.value === 'wild_sniper') &&
      (card.value === 'wild4' || card.value === 'wild_sniper')
    ) {
      return true;
    }
    return false;
  }

  if (card.color === 'wild') {
    return true;
  }

  return card.color === activeColor || card.value === topDiscard.value;
}

/**
 * Permite clicar em QUALQUER carta do mesmo número na mão se pelo menos
 * uma delas combinar com a mesa (ex: mesa Azul, mão tem 7 Azul + 7 Verde -> ambos liberam o combo).
 */
export function canPlayCardWithCombo(
  card: Card,
  hand: Card[],
  topDiscard: Card,
  activeColor: CardColor,
  pendingDrawCount: number,
  rules: GameRules
): boolean {
  if (isCardPlayable(card, topDiscard, activeColor, pendingDrawCount, rules)) {
    return true;
  }

  if (rules.enableSameNumberCombo !== false && pendingDrawCount === 0 && isNumberCard(card.value)) {
    return hand.some(
      (other) =>
        other.id !== card.id &&
        other.value === card.value &&
        isCardPlayable(other, topDiscard, activeColor, 0, rules)
    );
  }

  return false;
}

export function canJumpIn(card: Card, topDiscard: Card, rules: GameRules): boolean {
  if (!rules.jumpIn) return false;
  if (card.color === 'wild') return false;
  return card.color === topDiscard.color && card.value === topDiscard.value;
}

export function getNextPlayerIndex(
  currentIndex: number,
  direction: 1 | -1,
  playerCount: number,
  steps = 1
): number {
  return (currentIndex + direction * steps + playerCount * 4) % playerCount;
}

export function getCardLabel(value: CardValue): string {
  const labels: Record<CardValue, string> = {
    '0': '0', '1': '1', '2': '2', '3': '3', '4': '4',
    '5': '5', '6': '6', '7': '7', '8': '8', '9': '9',
    skip: 'Bloquear',
    reverse: 'Inverter',
    draw2: '+2',
    wild: 'Coringa',
    wild4: 'Coringa +4',
    wild_sniper: '+4 Sniper',
    k_shield: 'K-Shield',
    mass_discard: 'Descarte em Massa',
  };
  return labels[value];
}
