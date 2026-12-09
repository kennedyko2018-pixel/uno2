'use client';

import React from 'react';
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
  Send,
  X,
  CopyCheck,
  Sparkles,
  Globe,
  Loader2,
  Play,
  Trophy,
} from 'lucide-react';
import { useGameStore } from '@/store/useGameStore';
import { useSettingsStore } from '@/store/useSettingsStore';
import { getCardLabel, isCardPlayable } from '@/engine/rules';
import { Card, CardColor, CardValue } from '@/types/game';
import { soundFX } from '@/lib/audio';

interface InGameHUDProps {
  onOpenSettings: () => void;
  onOpenGroupRanking?: (groupCode: string) => void;
}

const COLOR_BADGE: Record<CardColor, { label: string; bg: string; ring: string }> = {
  red: { label: 'Vermelho', bg: 'bg-rose-600', ring: 'border-rose-400' },
  blue: { label: 'Azul', bg: 'bg-blue-600', ring: 'border-blue-400' },
  green: { label: 'Verde', bg: 'bg-emerald-600', ring: 'border-emerald-400' },
  yellow: { label: 'Amarelo', bg: 'bg-amber-500', ring: 'border-amber-300' },
};

function getMiniCardSymbol(value: CardValue): string {
  switch (value) {
    case 'skip':
      return '⊘';
    case 'reverse':
      return '⇄';
    case 'draw2':
      return '+2';
    case 'wild':
      return '✦';
    case 'wild4':
      return '+4';
    case 'wild_sniper':
      return '⌖4';
    case 'k_shield':
      return '⛨';
    case 'mass_discard':
      return '❖';
    default:
      return value;
  }
}

export function InGameHUD({ onOpenSettings, onOpenGroupRanking }: InGameHUDProps) {
  const {
    phase,
    players,
    localPlayerId,
    onlineRoomCode,
    activeGroupCode,
    isOnlineHost,
    currentTurnIndex,
    discardPile,
    activeColor,
    pendingDrawCount,
    selectedCardIds,
    recentlyDrawnCardId,
    turnNotice,
    pendingTargetAction,
    nineChallenge,
    rules,
    hasDrawnThisTurn,
    actionLog,
    winnerId,
    drawFromDeck,
    passTurn,
    handleLocalCardClick,
    selectAllMatchingValue,
    clearSelection,
    playSelectedCards,
    confirmWildColor,
    confirmTargetPlayer,
    pressNineButton,
    callKuno,
    catchUnprotectedKuno,
    rematch,
    returnToMenu,
  } = useGameStore();

  const { audio, toggleMute } = useSettingsStore();

  if (phase === 'menu') return null;

  const localPlayer = players.find((p) => p.id === localPlayerId);
  const currentPlayer = players[currentTurnIndex];
  const topDiscard = discardPile[discardPile.length - 1];
  const isMyTurn =
    phase === 'playing' && Boolean(localPlayer) && currentPlayer?.id === localPlayer?.id;

  const selectedCards: Card[] =
    localPlayer && selectedCardIds.length > 0
      ? selectedCardIds
          .map((id) => localPlayer.hand.find((c) => c.id === id))
          .filter((c): c is Card => Boolean(c))
      : [];

  const recentlyDrawnCard =
    isMyTurn && localPlayer && recentlyDrawnCardId
      ? localPlayer.hand.find((c) => c.id === recentlyDrawnCardId) ?? null
      : null;

  const totalSameValueInHand =
    localPlayer && selectedCards.length > 0
      ? localPlayer.hand.filter((c) => c.value === selectedCards[0].value).length
      : 0;

  const isSelectionPlayable = Boolean(
    topDiscard &&
      selectedCards.some((c) =>
        isCardPlayable(c, topDiscard, activeColor, pendingDrawCount, rules)
      )
  );

  const lastSelected = selectedCards[selectedCards.length - 1];
  const lastColorLabel =
    lastSelected && lastSelected.color !== 'wild'
      ? COLOR_BADGE[lastSelected.color].label
      : 'Escolher Cor';

  const remainingAfterSelection = localPlayer
    ? localPlayer.hand.length - selectedCards.length
    : 99;

  const showKunoBtn =
    localPlayer &&
    (localPlayer.hand.length <= 2 || remainingAfterSelection === 1) &&
    !localPlayer.hasCalledKuno &&
    phase === 'playing';

  const unprotectedOpponent = players.find(
    (p) => p.id !== localPlayer?.id && p.hand.length === 1 && !p.hasCalledKuno
  );

  const winner = players.find((p) => p.id === winnerId);
  const didLocalWin = Boolean(winner && winner.id === localPlayerId);

  const localPressedNine = Boolean(
    localPlayer && nineChallenge?.pressedPlayerIds.includes(localPlayer.id)
  );
  const nineLoser = nineChallenge?.loserId
    ? players.find((p) => p.id === nineChallenge.loserId)
    : null;

  const activeBadge = COLOR_BADGE[activeColor];
  const topCardBg =
    topDiscard?.color === 'wild'
      ? 'bg-zinc-900 border-kpixel-orange'
      : topDiscard
      ? `${COLOR_BADGE[topDiscard.color].bg} border-white`
      : `${activeBadge.bg} border-white`;

  const showPlayableDrawnNotice = Boolean(
    turnNotice &&
      turnNotice.variant === 'playable_drawn' &&
      isMyTurn &&
      localPlayer &&
      recentlyDrawnCard &&
      selectedCards.length === 0
  );

  const showStandardTurnNotice = Boolean(
    turnNotice &&
      turnNotice.variant !== 'playable_drawn' &&
      isMyTurn &&
      selectedCards.length === 0
  );

  return (
    <div className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between p-4 md:p-6">
      {/* Brilho sutil nas bordas quando é SUA VEZ */}
      {isMyTurn && (
        <div className="fixed inset-0 pointer-events-none border-2 border-kpixel-orange/35 shadow-[inset_0_0_48px_rgba(255,107,0,0.16)] transition-opacity" />
      )}

      {/* Barra Superior */}
      <div className="flex items-start justify-between gap-4">
        <div
          className={`kpixel-panel px-3.5 py-2.5 flex items-center gap-3.5 pointer-events-auto border-2 transition-all ${
            isMyTurn ? 'border-kpixel-orange shadow-kpixel-glow' : activeBadge.ring
          }`}
        >
          {topDiscard && (
            <div
              className={`w-10 h-14 rounded-lg border-2 ${topCardBg} flex flex-col items-center justify-center shadow-lg shrink-0 relative overflow-hidden`}
              title={`Topo da mesa: ${getCardLabel(topDiscard.value)}`}
            >
              <div className="w-7 h-9 rounded-full bg-white/95 -rotate-12 flex items-center justify-center shadow-inner">
                <span
                  className={`font-display font-black leading-none ${
                    getMiniCardSymbol(topDiscard.value).length > 1 ? 'text-xs' : 'text-base'
                  } text-zinc-950 rotate-12`}
                >
                  {getMiniCardSymbol(topDiscard.value)}
                </span>
              </div>
              {topDiscard.color === 'wild' && (
                <span
                  className={`absolute bottom-0.5 right-0.5 w-2.5 h-2.5 rounded-full ${activeBadge.bg} border border-white`}
                />
              )}
            </div>
          )}

          <div>
            <div className="text-[11px] uppercase tracking-wider text-zinc-400 font-display flex items-center gap-2">
              {isMyTurn ? (
                <span className="px-2 py-0.5 rounded-full bg-kpixel-orange text-black font-black text-[10px] inline-flex items-center gap-1 animate-pulse">
                  <span className="w-1.5 h-1.5 rounded-full bg-black" />
                  SUA VEZ
                </span>
              ) : (
                <span>VEZ DE {currentPlayer?.name ?? ''}</span>
              )}
              {activeGroupCode ? (
                <span className="px-1.5 py-0.5 rounded bg-kpixel-orange/20 text-kpixel-orange font-bold text-[10px] inline-flex items-center gap-1">
                  <Trophy className="w-2.5 h-2.5" /> GRUPO {activeGroupCode}
                </span>
              ) : (
                onlineRoomCode && (
                  <span className="px-1.5 py-0.5 rounded bg-kpixel-orange/20 text-kpixel-orange font-bold text-[10px] inline-flex items-center gap-1">
                    <Globe className="w-2.5 h-2.5" /> {onlineRoomCode}
                  </span>
                )
              )}
            </div>
            <div className="font-display font-bold text-sm flex items-center gap-2 mt-0.5">
              <span className={`w-3 h-3 rounded-full ${activeBadge.bg} shadow-md`} />
              <span>Cor Ativa: {activeBadge.label}</span>
            </div>
            {topDiscard && (
              <div className="text-[11px] text-zinc-400 font-medium">
                Na mesa:{' '}
                <span className="text-zinc-200 font-semibold">{getCardLabel(topDiscard.value)}</span>
              </div>
            )}
          </div>

          {pendingDrawCount > 0 && (
            <div className="ml-1 px-2.5 py-1 rounded-xl bg-rose-600 text-white font-display font-bold text-xs animate-pulse">
              ACUMULADO +{pendingDrawCount}
            </div>
          )}
          {isMyTurn && hasDrawnThisTurn && (
            <div className="ml-1 px-2.5 py-1 rounded-xl bg-kpixel-orange text-black font-display font-bold text-xs">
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
            {audio.muted ? (
              <VolumeX className="w-4 h-4 text-rose-400" />
            ) : (
              <Volume2 className="w-4 h-4" />
            )}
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

      {/* AVISO INTELIGENTE DE TURNO */}
      {showPlayableDrawnNotice && turnNotice && localPlayer && recentlyDrawnCard && (
        <div className="fixed top-20 md:top-5 left-1/2 -translate-x-1/2 z-30 pointer-events-auto max-w-[92vw]">
          <div className="kpixel-panel border-2 border-kpixel-orange px-4 py-3 flex flex-wrap items-center justify-center gap-3 shadow-kpixel-glow">
            <div className="flex items-center gap-2 text-xs md:text-sm font-display font-bold text-white">
              <Sparkles className="w-4 h-4 text-kpixel-orange shrink-0" />
              <span>{turnNotice.message}</span>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => handleLocalCardClick(recentlyDrawnCard.id)}
                className="px-4 py-2 rounded-xl bg-halftone-orange hover:bg-kpixel-orangeHover text-black font-display font-black text-xs flex items-center gap-1.5 shadow-kpixel-glow transition-transform hover:scale-105 active:scale-95"
              >
                <Send className="w-3.5 h-3.5" />
                JOGAR {getCardLabel(recentlyDrawnCard.value).toUpperCase()}
              </button>
              <button
                onClick={() => {
                  soundFX.play('click');
                  passTurn(localPlayer.id);
                }}
                className="px-4 py-2 rounded-xl bg-kpixel-surfaceLight hover:bg-white/15 border border-white/20 text-white font-display font-bold text-xs flex items-center gap-1.5 transition-colors"
              >
                <SkipForward className="w-3.5 h-3.5 text-kpixel-orange" />
                PASSAR A VEZ
              </button>
            </div>
          </div>
        </div>
      )}

      {showStandardTurnNotice && turnNotice && (
        <div className="fixed top-20 md:top-5 left-1/2 -translate-x-1/2 z-30 pointer-events-auto max-w-[92vw]">
          <div
            className={`kpixel-panel px-5 py-3 flex items-center gap-3 border-2 shadow-2xl ${
              turnNotice.variant === 'auto_draw'
                ? 'border-kpixel-orange text-white shadow-kpixel-glow'
                : 'border-rose-500/80 text-zinc-100'
            }`}
          >
            {turnNotice.variant === 'auto_draw' ? (
              <Layers className="w-5 h-5 text-kpixel-orange animate-bounce shrink-0" />
            ) : (
              <SkipForward className="w-5 h-5 text-rose-400 animate-pulse shrink-0" />
            )}
            <span className="font-display font-bold text-xs md:text-sm tracking-wide">
              {turnNotice.message}
            </span>
          </div>
        </div>
      )}

      {/* BARRA DE SELEÇÃO MÚLTIPLA */}
      {isMyTurn && selectedCards.length > 0 && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-30 pointer-events-auto max-w-[92vw]">
          <div className="kpixel-panel border-kpixel-orange/70 px-4 py-3 flex flex-wrap items-center justify-center gap-3 shadow-kpixel-glow">
            <div className="flex items-center gap-1.5">
              {selectedCards.map((c, idx) => {
                const bg =
                  c.color === 'wild'
                    ? 'bg-zinc-800 border border-kpixel-orange'
                    : COLOR_BADGE[c.color].bg;
                return (
                  <div
                    key={c.id}
                    className={`px-2.5 py-1 rounded-lg ${bg} text-white font-display font-bold text-xs flex items-center gap-1`}
                    title={idx === selectedCards.length - 1 ? 'Fica no topo' : undefined}
                  >
                    <span>{getCardLabel(c.value)}</span>
                    {idx === selectedCards.length - 1 && selectedCards.length > 1 && (
                      <span className="text-[10px] opacity-90">★</span>
                    )}
                  </div>
                );
              })}
            </div>

            {selectedCards.length < totalSameValueInHand && (
              <button
                onClick={selectAllMatchingValue}
                className="px-3 py-2 rounded-xl bg-kpixel-surfaceLight hover:border-kpixel-orange border border-kpixel-border text-zinc-100 font-display font-bold text-xs flex items-center gap-1.5"
              >
                <CopyCheck className="w-3.5 h-3.5 text-kpixel-orange" />
                TODAS ({totalSameValueInHand}x)
              </button>
            )}

            <button
              disabled={!isSelectionPlayable}
              onClick={playSelectedCards}
              className="px-5 py-2 rounded-xl bg-halftone-orange hover:bg-kpixel-orangeHover disabled:opacity-40 text-black font-display font-black text-xs flex items-center gap-2 shadow-kpixel-glow transition-transform hover:scale-105 active:scale-95"
            >
              <Send className="w-3.5 h-3.5" />
              {isSelectionPlayable
                ? `JOGAR ${selectedCards.length}x (${lastColorLabel})`
                : `SELECIONE TAMBÉM A COR ${activeBadge.label.toUpperCase()}`}
            </button>

            <button
              onClick={clearSelection}
              className="p-2 rounded-xl bg-kpixel-bg hover:bg-rose-600/20 text-zinc-400 hover:text-rose-400 border border-kpixel-border"
              title="Cancelar seleção"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* DESAFIO DO 9 */}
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

      {/* Log Visual & Ações do Turno */}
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
              title="Comprar uma carta do monte"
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
              {activeGroupCode ? `RANKING ATUALIZADO • GRUPO ${activeGroupCode}` : 'FIM DE PARTIDA'}
            </div>

            {winner.photoUrl && (
              <div className="flex justify-center">
                <img
                  src={winner.photoUrl}
                  alt={winner.name}
                  className="w-20 h-20 rounded-full object-cover border-4 border-kpixel-orange shadow-kpixel-glow"
                />
              </div>
            )}

            <h2 className="font-display font-bold text-4xl">
              {didLocalWin ? 'VOCÊ VENCEU!' : `${winner.name} Venceu!`}
            </h2>
            <p className="text-zinc-400 text-sm">
              {activeGroupCode
                ? 'Partida, vitória e derrotas já foram registradas no ranking do grupo!'
                : didLocalWin
                ? 'Vitória registrada nas suas estatísticas do K-Pixel Lab.'
                : 'Não foi dessa vez. Hora da revanche!'}
            </p>

            <div className="space-y-2.5 pt-1">
              {!onlineRoomCode || isOnlineHost ? (
                <button
                  onClick={() => {
                    rematch();
                  }}
                  className="w-full py-3.5 rounded-2xl bg-halftone-orange hover:bg-kpixel-orangeHover text-black font-display font-black text-base flex items-center justify-center gap-2 shadow-kpixel-glow transition-transform hover:scale-[1.01]"
                >
                  <Play className="w-5 h-5 fill-black" />
                  {onlineRoomCode ? 'JOGAR NOVAMENTE (MESMA MESA)' : 'JOGAR NOVAMENTE'}
                </button>
              ) : (
                <div className="w-full py-3.5 px-4 rounded-2xl bg-kpixel-bg border border-kpixel-orange/40 text-zinc-200 font-display font-bold text-xs flex items-center justify-center gap-2">
                  <Loader2 className="w-4 h-4 text-kpixel-orange animate-spin" />
                  Aguardando revanche na mesa...
                </div>
              )}

              {activeGroupCode && onOpenGroupRanking && (
                <button
                  onClick={() => {
                    soundFX.play('click');
                    const groupCode = activeGroupCode;
                    returnToMenu();
                    onOpenGroupRanking(groupCode);
                  }}
                  className="w-full py-3 rounded-2xl bg-kpixel-orange/15 hover:bg-kpixel-orange/25 border border-kpixel-orange/60 text-kpixel-orange font-display font-bold text-sm flex items-center justify-center gap-2 transition-colors"
                >
                  <Trophy className="w-4 h-4" /> VER RANKING DO GRUPO
                </button>
              )}

              <button
                onClick={() => {
                  soundFX.play('click');
                  returnToMenu();
                }}
                className="w-full py-3 rounded-2xl bg-kpixel-surfaceLight hover:border-white/30 border border-kpixel-border text-zinc-200 font-display font-bold text-sm flex items-center justify-center gap-2 transition-colors"
              >
                <RotateCcw className="w-4 h-4" />
                {onlineRoomCode ? 'SAIR DA MESA' : 'VOLTAR AO MENU'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
