'use client';

import React, { useEffect, useState } from 'react';
import {
  Volume2,
  VolumeX,
  Settings,
  LogOut,
  AlertTriangle,
  RotateCcw,
  Layers,
  SkipForward,
  Hand,
  Check,
} from 'lucide-react';
import { useGameStore } from '@/store/useGameStore';
import { useSettingsStore } from '@/store/useSettingsStore';
import { isCardPlayable } from '@/engine/rules';
import { CardColor } from '@/types/game';
import { soundFX } from '@/lib/audio';

interface InGameHUDProps {
  onOpenSettings: () => void;
}

const COLOR_BADGE: Record<CardColor, { label: string; bg: string }> = {
  red: { label: 'Vermelho', bg: 'bg-rose-600' },
  blue: { label: 'Azul', bg: 'bg-blue-600' },
  green: { label: 'Verde', bg: 'bg-emerald-600' },
  yellow: { label: 'Amarelo', bg: 'bg-amber-500' },
};

export function InGameHUD({ onOpenSettings }: InGameHUDProps) {
  const {
    phase,
    players,
    currentTurnIndex,
    discardPile,
    activeColor,
    pendingDrawCount,
    pendingComboCard,
    pendingTargetAction,
    nineChallenge,
    rules,
    hasDrawnThisTurn,
    actionLog,
    winnerId,
    drawFromDeck,
    passTurn,
    confirmCombo,
    cancelCombo,
    confirmWildColor,
    confirmTargetPlayer,
    pressNineButton,
    callKuno,
    catchUnprotectedKuno,
    returnToMenu,
  } = useGameStore();

  const { audio, toggleMute } = useSettingsStore();

  const localPlayer = players.find((p) => !p.isBot);
  const topDiscard = discardPile[discardPile.length - 1];

  const matchingComboCards =
    phase === 'choosing_combo' && pendingComboCard && localPlayer
      ? localPlayer.hand.filter((c) => c.value === pendingComboCard.value)
      : [];

  const [selectedComboIds, setSelectedComboIds] = useState<string[]>([]);
  const [topComboId, setTopComboId] = useState<string>('');

  useEffect(() => {
    if (phase === 'choosing_combo' && pendingComboCard && localPlayer) {
      const same = localPlayer.hand.filter((c) => c.value === pendingComboCard.value);
      setSelectedComboIds(same.map((c) => c.id));
      setTopComboId(pendingComboCard.id);
    }
  }, [phase, pendingComboCard, localPlayer]);

  if (phase === 'menu') return null;

  const currentPlayer = players[currentTurnIndex];
  const isMyTurn = phase === 'playing' && localPlayer && currentPlayer?.id === localPlayer.id;

  const showKunoBtn =
    localPlayer && localPlayer.hand.length <= 2 && !localPlayer.hasCalledKuno && phase === 'playing';

  const unprotectedOpponent = players.find(
    (p) => p.id !== localPlayer?.id && p.hand.length === 1 && !p.hasCalledKuno
  );

  const winner = players.find((p) => p.id === winnerId);

  const canPlayClickedAlone = Boolean(
    pendingComboCard &&
      topDiscard &&
      isCardPlayable(pendingComboCard, topDiscard, activeColor, pendingDrawCount, rules)
  );

  const isComboSelectionValid = Boolean(
    topDiscard &&
      matchingComboCards
        .filter((c) => selectedComboIds.includes(c.id))
        .some((c) => isCardPlayable(c, topDiscard, activeColor, pendingDrawCount, rules))
  );

  const topSelectedCard = matchingComboCards.find((c) => c.id === topComboId);
  const topColorLabel =
    topSelectedCard && topSelectedCard.color !== 'wild'
      ? COLOR_BADGE[topSelectedCard.color].label
      : '';

  const toggleComboCard = (cardId: string) => {
    setSelectedComboIds((prev) => {
      if (prev.includes(cardId)) {
        if (prev.length === 1) return prev;
        const next = prev.filter((id) => id !== cardId);
        // Garante que não remova a única carta que combina com a cor da mesa
        if (
          topDiscard &&
          !matchingComboCards
            .filter((c) => next.includes(c.id))
            .some((c) => isCardPlayable(c, topDiscard, activeColor, pendingDrawCount, rules))
        ) {
          return prev;
        }
        if (topComboId === cardId) setTopComboId(next[next.length - 1]);
        return next;
      }
      return [...prev, cardId];
    });
  };

  const handleConfirmCombo = () => {
    if (!isComboSelectionValid) return;
    const ordered = [
      ...selectedComboIds.filter((id) => id !== topComboId),
      ...(selectedComboIds.includes(topComboId) ? [topComboId] : []),
    ];
    confirmCombo(ordered);
  };

  const localPressedNine =
    Boolean(localPlayer && nineChallenge?.pressedPlayerIds.includes(localPlayer.id));
  const nineLoser = nineChallenge?.loserId
    ? players.find((p) => p.id === nineChallenge.loserId)
    : null;

  return (
    <div className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between p-4 md:p-6">
      {/* Barra Superior */}
      <div className="flex items-start justify-between gap-4">
        <div className="kpixel-panel px-4 py-2.5 flex items-center gap-3 pointer-events-auto">
          <div className={`w-4 h-4 rounded-full ${COLOR_BADGE[activeColor].bg} shadow-md`} />
          <div>
            <div className="text-[11px] uppercase tracking-wider text-zinc-400 font-display">
              {isMyTurn ? 'SUA VEZ' : `VEZ DE ${currentPlayer?.name ?? ''}`}
            </div>
            <div className="font-display font-bold text-sm">
              Cor Ativa: {COLOR_BADGE[activeColor].label}
            </div>
          </div>
          {pendingDrawCount > 0 && (
            <div className="ml-2 px-2.5 py-1 rounded-xl bg-rose-600 text-white font-display font-bold text-xs animate-pulse">
              ACUMULADO +{pendingDrawCount}
            </div>
          )}
          {isMyTurn && hasDrawnThisTurn && (
            <div className="ml-2 px-2.5 py-1 rounded-xl bg-kpixel-orange text-black font-display font-bold text-xs">
              CARTA JOGÁVEL!
            </div>
          )}
        </div>

        {/* Controles Rápidos */}
        <div className="flex items-center gap-2 pointer-events-auto">
          <button
            onClick={toggleMute}
            className="p-2.5 rounded-xl kpixel-panel hover:border-kpixel-orange transition-colors"
            title="Silenciar"
          >
            {audio.muted ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4" />}
          </button>
          <button
            onClick={onOpenSettings}
            className="p-2.5 rounded-xl kpixel-panel hover:border-kpixel-orange transition-colors"
            title="Configurações"
          >
            <Settings className="w-4 h-4" />
          </button>
          <button
            onClick={() => {
              soundFX.play('click');
              returnToMenu();
            }}
            className="p-2.5 rounded-xl kpixel-panel hover:border-rose-500 text-zinc-300 hover:text-rose-400 transition-colors"
            title="Sair para o Menu"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* DESAFIO DO 9: Botão em posição aleatória a cada vez */}
      {phase === 'nine_challenge' && nineChallenge && localPlayer && (
        <div
          style={{
            left: `${nineChallenge.posX}%`,
            top: `${nineChallenge.posY}%`,
            transform: 'translate(-50%, -50%)',
          }}
          className="fixed z-50 pointer-events-auto"
        >
          {nineLoser ? (
            <div className="px-6 py-4 rounded-3xl bg-rose-600 border-2 border-white text-white font-display font-black text-lg shadow-2xl text-center animate-bounce">
              {nineLoser.id === localPlayer.id
                ? `VOCÊ DEMOROU! +${nineChallenge.nineCount}`
                : `${nineLoser.name} COMEU +${nineChallenge.nineCount}!`}
            </div>
          ) : localPressedNine ? (
            <div className="px-6 py-4 rounded-3xl bg-emerald-600 border-2 border-emerald-300 text-white font-display font-bold text-base shadow-xl flex items-center gap-2">
              <Check className="w-5 h-5" /> VOCÊ BATEU!
            </div>
          ) : (
            <button
              onClick={() => pressNineButton(localPlayer.id)}
              className="px-7 py-5 rounded-3xl bg-halftone-orange hover:bg-kpixel-orangeHover border-4 border-white text-black font-display font-black text-2xl shadow-[0_0_40px_rgba(255,107,0,0.85)] flex items-center gap-3 animate-pulse active:scale-90 transition-transform cursor-pointer"
            >
              <Hand className="w-7 h-7 fill-black" />
              <span>BATE NO 9!</span>
              <span className="px-2.5 py-0.5 rounded-xl bg-black text-kpixel-orange text-sm">
                +{nineChallenge.nineCount}
              </span>
            </button>
          )}
        </div>
      )}

      {/* Log Visual (Esquerda) & Ações do Turno / Botão K-UNO (Direita) */}
      <div className="flex items-end justify-between">
        <div className="hidden md:flex flex-col gap-1.5 max-w-xs">
          {actionLog.slice(0, 4).map((entry, idx) => (
            <div
              key={entry.id}
              style={{ opacity: 1 - idx * 0.18 }}
              className="px-3.5 py-1.5 rounded-xl bg-kpixel-surface/95 border border-white/10 text-xs font-medium text-zinc-200 flex items-center gap-2"
            >
              <span
                className={`w-2 h-2 rounded-full shrink-0 ${
                  entry.highlightColor === 'orange'
                    ? 'bg-kpixel-orange'
                    : entry.highlightColor
                    ? COLOR_BADGE[entry.highlightColor].bg
                    : 'bg-zinc-500'
                }`}
              />
              <span className="truncate">{entry.message}</span>
            </div>
          ))}
        </div>

        <div className="flex flex-col items-end gap-2.5 pointer-events-auto mb-24 md:mb-4">
          {unprotectedOpponent && localPlayer && (
            <button
              onClick={() => {
                soundFX.play('special');
                catchUnprotectedKuno(localPlayer.id, unprotectedOpponent.id);
              }}
              className="px-4 py-2.5 rounded-2xl bg-rose-600 hover:bg-rose-500 text-white font-display font-bold text-xs flex items-center gap-2 shadow-lg animate-bounce"
            >
              <AlertTriangle className="w-4 h-4" /> DENUNCIAR {unprotectedOpponent.name} (+2)
            </button>
          )}

          {showKunoBtn && localPlayer && (
            <button
              onClick={() => callKuno(localPlayer.id)}
              className="px-7 py-3.5 rounded-3xl bg-halftone-orange hover:bg-kpixel-orangeHover text-black font-display font-black text-xl shadow-kpixel-glow transition-transform hover:scale-105 active:scale-95"
            >
              K-UNO!
            </button>
          )}

          {isMyTurn && localPlayer && !hasDrawnThisTurn && (
            <button
              onClick={() => drawFromDeck(localPlayer.id)}
              className="px-4 py-2.5 rounded-2xl kpixel-panel hover:border-kpixel-orange text-white font-display font-bold text-xs flex items-center gap-2 transition-transform hover:scale-105"
            >
              <Layers className="w-4 h-4 text-kpixel-orange" />
              {pendingDrawCount > 0 ? `COMPRAR +${pendingDrawCount}` : 'COMPRAR CARTA'}
            </button>
          )}

          {isMyTurn && localPlayer && hasDrawnThisTurn && (
            <button
              onClick={() => {
                soundFX.play('click');
                passTurn(localPlayer.id);
              }}
              className="px-5 py-2.5 rounded-2xl bg-kpixel-surfaceLight hover:bg-kpixel-orange hover:text-black border border-kpixel-orange text-white font-display font-bold text-xs flex items-center gap-2 shadow-kpixel-glow transition-all"
            >
              <SkipForward className="w-4 h-4" /> PASSAR A VEZ
            </button>
          )}
        </div>
      </div>

      {/* Modal: Combo de Mesmo Número */}
      {phase === 'choosing_combo' && pendingComboCard && (
        <div className="fixed inset-0 z-30 bg-black/65 flex items-center justify-center pointer-events-auto p-4">
          <div className="kpixel-panel p-6 max-w-md w-full space-y-4 text-center">
            <div className="inline-block px-3 py-1 rounded-full bg-halftone-orange text-black font-display font-bold text-xs">
              COMBO DO NÚMERO {pendingComboCard.value}
            </div>
            <h3 className="font-display font-bold text-lg">
              Jogar seus &ldquo;{pendingComboCard.value}&rdquo; juntos?
            </h3>
            <p className="text-xs text-zinc-400">
              Clique em &ldquo;Pôr no topo&rdquo; para escolher qual cor fica valendo na mesa.
            </p>

            <div className="flex flex-wrap justify-center gap-3 py-2">
              {matchingComboCards.map((c) => {
                const isSelected = selectedComboIds.includes(c.id);
                const isTop = topComboId === c.id;
                const badge =
                  c.color !== 'wild'
                    ? COLOR_BADGE[c.color]
                    : { label: 'Coringa', bg: 'bg-zinc-800' };

                return (
                  <div key={c.id} className="flex flex-col items-center gap-1.5">
                    <button
                      onClick={() => toggleComboCard(c.id)}
                      className={`w-16 h-24 rounded-2xl ${badge.bg} font-display font-black text-3xl text-white border-4 transition-all ${
                        isSelected
                          ? 'border-white scale-105 shadow-lg'
                          : 'border-transparent opacity-35 scale-95'
                      }`}
                    >
                      {c.value}
                    </button>
                    {isSelected && (
                      <button
                        onClick={() => setTopComboId(c.id)}
                        className={`px-2 py-0.5 rounded-lg text-[10px] font-display font-bold ${
                          isTop
                            ? 'bg-kpixel-orange text-black'
                            : 'bg-kpixel-bg text-zinc-400 hover:text-white'
                        }`}
                      >
                        {isTop ? 'FICA NO TOPO ★' : 'Pôr no topo'}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="flex gap-2.5 pt-2">
              <button
                onClick={cancelCombo}
                className="px-4 py-3 rounded-xl bg-kpixel-bg border border-kpixel-border text-zinc-300 font-display font-bold text-xs"
              >
                CANCELAR
              </button>
              {canPlayClickedAlone && (
                <button
                  onClick={() => confirmCombo([pendingComboCard.id])}
                  className="px-4 py-3 rounded-xl bg-kpixel-surfaceLight hover:border-white/30 border border-kpixel-border text-white font-display font-bold text-xs"
                >
                  SÓ 1
                </button>
              )}
              <button
                disabled={!isComboSelectionValid}
                onClick={handleConfirmCombo}
                className="flex-1 py-3 rounded-xl bg-halftone-orange disabled:opacity-40 text-black font-display font-black text-sm shadow-kpixel-glow"
              >
                JOGAR {selectedComboIds.length}x{topColorLabel ? ` (${topColorLabel})` : ''}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Seletor de Cor (Coringa) */}
      {phase === 'choosing_color' && (
        <div className="fixed inset-0 z-30 bg-black/65 flex items-center justify-center pointer-events-auto">
          <div className="kpixel-panel p-6 text-center space-y-4">
            <h3 className="font-display font-bold text-lg">ESCOLHA A NOVA COR</h3>
            <div className="grid grid-cols-2 gap-3">
              {(['red', 'blue', 'green', 'yellow'] as CardColor[]).map((c) => (
                <button
                  key={c}
                  onClick={() => {
                    soundFX.play('special');
                    confirmWildColor(c);
                  }}
                  className={`w-32 py-4 rounded-2xl ${COLOR_BADGE[c].bg} font-display font-bold text-white shadow-lg hover:scale-105 transition-transform`}
                >
                  {COLOR_BADGE[c].label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Modal: Seletor de Alvo (+4 Sniper ou Regra do 7) */}
      {phase === 'choosing_target' && localPlayer && (
        <div className="fixed inset-0 z-30 bg-black/65 flex items-center justify-center pointer-events-auto">
          <div className="kpixel-panel p-6 text-center space-y-4 max-w-sm w-full">
            <h3 className="font-display font-bold text-lg">
              {pendingTargetAction === 'sniper_draw4'
                ? 'ALVO DO +4 SNIPER'
                : 'TROCAR DE MÃO COM QUEM?'}
            </h3>
            <div className="flex flex-col gap-2">
              {players
                .filter((p) => p.id !== localPlayer.id)
                .map((op) => (
                  <button
                    key={op.id}
                    onClick={() => {
                      soundFX.play('special');
                      confirmTargetPlayer(op.id);
                    }}
                    className="py-3 px-4 rounded-xl bg-kpixel-bg border border-kpixel-border hover:border-kpixel-orange flex justify-between items-center font-display font-bold text-sm"
                  >
                    <span>{op.name}</span>
                    <span className="text-kpixel-orange">{op.hand.length} cartas</span>
                  </button>
                ))}
            </div>
          </div>
        </div>
      )}

      {/* Tela de Fim de Partida */}
      {phase === 'round_over' && winner && (
        <div className="fixed inset-0 z-40 bg-black/75 flex items-center justify-center pointer-events-auto p-4">
          <div className="kpixel-panel p-8 max-w-md w-full text-center space-y-5">
            <div className="inline-block px-4 py-1 rounded-full bg-halftone-orange text-black font-display font-bold text-xs">
              FIM DE PARTIDA
            </div>
            <h2 className="font-display font-bold text-4xl">
              {winner.isBot ? `${winner.name} Venceu!` : 'VOCÊ VENCEU!'}
            </h2>
            <p className="text-zinc-400 text-sm">
              {winner.isBot
                ? 'Os bots levaram essa. Hora da revanche!'
                : 'Vitória registrada nas suas estatísticas do K-Pixel Lab.'}
            </p>
            <button
              onClick={() => {
                soundFX.play('click');
                returnToMenu();
              }}
              className="w-full py-3.5 rounded-2xl bg-halftone-orange text-black font-display font-bold text-base flex items-center justify-center gap-2 shadow-kpixel-glow"
            >
              <RotateCcw className="w-5 h-5" /> VOLTAR AO MENU
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
