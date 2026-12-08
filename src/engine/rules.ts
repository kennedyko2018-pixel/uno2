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
  // Se há compra pendente (+2/+4 acumulado)
  if (pendingDrawCount > 0) {
    // K-Shield sempre pode defender contra compras acumuladas
    if (rules.enableKunoCards && card.value === 'k_shield') {
      return true;
    }
    if (!rules.stacking) {
      return false;
    }
    // Empilhamento: +2 sobre +2, ou +4/+4 Sniper sobre +4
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

  // Coringas sempre podem ser jogados quando não há pendência
  if (card.color === 'wild') {
    return true;
  }

  // Combinação de cor ativa ou valor idêntico
  return card.color === activeColor || card.value === topDiscard.value;
}

/** Verifica se uma carta pode dar Corte (Jump-In) fora do turno */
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
