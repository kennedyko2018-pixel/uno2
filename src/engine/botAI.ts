import {
  BotDifficulty,
  Card,
  CardColor,
  GameRules,
  Player,
} from '@/types/game';
import { BotSpeed } from '@/types/settings';
import { CARD_COLORS } from './deck';
import { isCardPlayable } from './rules';

export interface BotDecision {
  action: 'play' | 'draw';
  card?: Card;
  chosenColor?: CardColor;
  targetPlayerId?: string;
  thinkingMs: number;
}

const SPEED_MULTIPLIER: Record<BotSpeed, number> = {
  calm: 1.3,
  realistic: 1.0,
  dynamic: 0.72,
};

export const ANGRY_QUOTES = [
  'Sério isso?!',
  'Ah não!',
  'Tô marcado!',
  'De novo eu?!',
  'Vou dar o troco!',
  'Sem piedade...',
];

export const CELEBRATE_QUOTES = [
  'K-UNO! Segura!',
  'Falta só uma!',
  'Já era pra vocês!',
];

export function pickRandomQuote(list: string[]): string {
  return list[Math.floor(Math.random() * list.length)];
}

/** Calcula tempo de pensamento humano (1.3s a 3.2s) baseado no contexto */
export function computeThinkingTime(
  playableCount: number,
  isWildOrSpecial: boolean,
  botSpeed: BotSpeed
): number {
  let baseMs: number;
  if (playableCount === 0) {
    baseMs = 1200 + Math.random() * 450; // Olha o leque antes de comprar
  } else if (playableCount === 1 && !isWildOrSpecial) {
    baseMs = 1300 + Math.random() * 400; // Jogada óbvia
  } else if (isWildOrSpecial) {
    baseMs = 2200 + Math.random() * 900; // Decisão estratégica / Coringa
  } else {
    baseMs = 1600 + Math.random() * 800; // Várias opções
  }

  return Math.round(baseMs * SPEED_MULTIPLIER[botSpeed]);
}

function chooseBestColor(bot: Player, opponents: Player[], difficulty: BotDifficulty): CardColor {
  const counts: Record<CardColor, number> = { red: 0, blue: 0, green: 0, yellow: 0 };

  for (const card of bot.hand) {
    if (card.color !== 'wild') {
      counts[card.color] += 1;
    }
  }

  // Em nível Mestre, dá bônus para cores que o próximo oponente comprou recentemente
  if (difficulty === 'master' && opponents.length > 0) {
    const threat = opponents.reduce((min, p) => (p.hand.length < min.hand.length ? p : min), opponents[0]);
    for (const missing of threat.knownMissingColors ?? []) {
      counts[missing] += 2.5;
    }
  }

  let bestColor: CardColor = CARD_COLORS[Math.floor(Math.random() * CARD_COLORS.length)];
  let maxScore = -1;

  for (const color of CARD_COLORS) {
    if (counts[color] > maxScore) {
      maxScore = counts[color];
      bestColor = color;
    }
  }
  return bestColor;
}

export function decideBotMove(
  bot: Player,
  players: Player[],
  topDiscard: Card,
  activeColor: CardColor,
  pendingDrawCount: number,
  rules: GameRules,
  botSpeed: BotSpeed
): BotDecision {
  const difficulty: BotDifficulty = bot.difficulty ?? 'strategic';
  const playable = bot.hand.filter((c) =>
    isCardPlayable(c, topDiscard, activeColor, pendingDrawCount, rules)
  );

  if (playable.length === 0) {
    return {
      action: 'draw',
      thinkingMs: computeThinkingTime(0, false, botSpeed),
    };
  }

  const opponents = players.filter((p) => p.id !== bot.id);
  const imminentWinner = opponents.find((p) => p.hand.length <= 2);

  let chosenCard: Card;

  if (difficulty === 'casual') {
    chosenCard = playable[Math.floor(Math.random() * playable.length)];
  } else {
    // Pontuação estratégica para cada carta jogável
    const scored = playable.map((card) => {
      let score = 10;

      // Prioriza defesa K-Shield se houver compra pendente
      if (pendingDrawCount > 0 && card.value === 'k_shield') score += 50;

      // Se alguém está perto de vencer, prioriza ataque (+4, +2, Sniper, Bloqueio)
      if (imminentWinner) {
        if (card.value === 'wild_sniper' || card.value === 'wild4') score += 45;
        if (card.value === 'draw2' || card.value === 'skip') score += 30;
      } else {
        // Caso contrário, guarda Coringas para momentos críticos
        if (card.color === 'wild') score -= 18;
      }

      // Descarte em massa rende muito se tiver várias da mesma cor
      if (card.value === 'mass_discard') {
        const sameColorCount = bot.hand.filter((c) => c.color === card.color).length;
        score += sameColorCount * 12;
      }

      // Prioriza cores que o bot mais tem na mão
      if (card.color !== 'wild') {
        const colorCount = bot.hand.filter((c) => c.color === card.color).length;
        score += colorCount * 3;
      }

      // Pequeno ruído para não parecer robótico
      score += Math.random() * (difficulty === 'master' ? 2 : 6);
      return { card, score };
    });

    scored.sort((a, b) => b.score - a.score);
    chosenCard = scored[0].card;
  }

  const isSpecial =
    chosenCard.color === 'wild' ||
    ['draw2', 'skip', 'reverse', 'k_shield', 'mass_discard'].includes(chosenCard.value);

  // Escolhe alvo para +4 Sniper ou Regra do 7
  let targetPlayerId: string | undefined;
  if (chosenCard.value === 'wild_sniper' || (rules.sevenZero && chosenCard.value === '7')) {
    const bestTarget = opponents.reduce(
      (min, p) => (p.hand.length < min.hand.length ? p : min),
      opponents[0]
    );
    targetPlayerId = bestTarget?.id;
  }

  return {
    action: 'play',
    card: chosenCard,
    chosenColor: chosenCard.color === 'wild' ? chooseBestColor(bot, opponents, difficulty) : undefined,
    targetPlayerId,
    thinkingMs: computeThinkingTime(playable.length, isSpecial, botSpeed),
  };
}
