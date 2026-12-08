'use client';

import React, { useEffect, useState } from 'react';
import {
  X,
  Copy,
  Link2,
  Check,
  Bot,
  Play,
  UserX,
  Wifi,
  WifiOff,
  Plus,
  LogIn,
} from 'lucide-react';
import {
  createOnlineRoom,
  joinOnlineRoom,
  subscribeToRoom,
  toggleSeatReady,
  fillEmptySeatsWithBots,
  kickSeat,
  leaveOnlineRoom,
  pushGameStateToRoom,
} from '@/lib/multiplayer';
import { getLocalPlayerUid, isFirebaseConfigured } from '@/lib/firebase';
import { OnlineRoom } from '@/types/multiplayer';
import { useProfileStore } from '@/store/useProfileStore';
import { useGameStore } from '@/store/useGameStore';
import { AVATAR_PRESETS, createDeck } from '@/engine/deck';
import { sortHand } from '@/engine/rules';
import { Player } from '@/types/game';
import { soundFX } from '@/lib/audio';

interface OnlineLobbyModalProps {
  initialCode?: string;
  onClose: () => void;
}

export function OnlineLobbyModal({ initialCode = '', onClose }: OnlineLobbyModalProps) {
  const profile = useProfileStore();
  const startMatch = useGameStore((s) => s.startMatch);
  const localUid = getLocalPlayerUid();
  const localAvatar =
    AVATAR_PRESETS.find((a) => a.id === profile.avatarId) ?? AVATAR_PRESETS[0];

  const [joinCodeInput, setJoinCodeInput] = useState(initialCode);
  const [activeCode, setActiveCode] = useState<string | null>(null);
  const [mySeatIndex, setMySeatIndex] = useState<number>(0);
  const [room, setRoom] = useState<OnlineRoom | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [copiedType, setCopiedType] = useState<'code' | 'link' | null>(null);

  useEffect(() => {
    if (!activeCode) return;
    const unsub = subscribeToRoom(activeCode, (updatedRoom) => {
      if (!updatedRoom) {
        setError('A sala foi encerrada pelo Host.');
        setActiveCode(null);
        setRoom(null);
        return;
      }
      setRoom(updatedRoom);

      // Se o Host iniciou a partida, entra na mesa 3D sincronizada
      if (updatedRoom.status === 'playing') {
        const seatsArr = Object.values(updatedRoom.seats ?? {}).sort(
          (a, b) => a.seatIndex - b.seatIndex
        );
        const deck = createDeck(updatedRoom.rules.enableKunoCards);
        const players: Player[] = seatsArr.map((s) => {
          const hand = deck.splice(0, 7);
          const isLocal = s.uid === localUid;
          return {
            id: s.uid ?? `seat_${s.seatIndex}`,
            name: s.name,
            seatIndex: s.seatIndex,
            isBot: s.isBot,
            difficulty: s.isBot ? 'strategic' : undefined,
            avatar: s.avatar,
            hand: isLocal ? sortHand(hand) : hand,
            hasCalledKuno: false,
            animationState: 'idle',
          };
        });

        startMatch({
          playerCount: Math.max(2, Math.min(4, players.length)) as 2 | 3 | 4,
          botDifficulty: 'strategic',
          rules: updatedRoom.rules,
          tableTheme: updatedRoom.tableTheme,
          customPlayers: players,
        });
        onClose();
      }
    });

    return () => unsub();
  }, [activeCode, localUid, onClose, startMatch]);

  const handleCreate = async () => {
    setError(null);
    setLoading(true);
    try {
      soundFX.play('click');
      const code = await createOnlineRoom(profile.name, localAvatar);
      setActiveCode(code);
      setMySeatIndex(0);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao criar sala.');
    } finally {
      setLoading(false);
    }
  };

  const handleJoin = async () => {
    if (joinCodeInput.trim().length < 4) {
      setError('Digite um código válido de 5 caracteres.');
      return;
    }
    setError(null);
    setLoading(true);
    try {
      soundFX.play('click');
      const res = await joinOnlineRoom(joinCodeInput, profile.name, localAvatar);
      setActiveCode(res.code);
      setMySeatIndex(res.seatIndex);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao entrar na sala.');
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = (type: 'code' | 'link') => {
    if (!activeCode) return;
    const text =
      type === 'code'
        ? activeCode
        : `${window.location.origin}/?room=${activeCode}`;
    navigator.clipboard.writeText(text);
    soundFX.play('click');
    setCopiedType(type);
    setTimeout(() => setCopiedType(null), 1800);
  };

  const handleClose = async () => {
    if (activeCode && room) {
      await leaveOnlineRoom(activeCode, mySeatIndex, room.hostUid === localUid);
    }
    onClose();
  };

  const isHost = room?.hostUid === localUid;
  const seats = room?.seats ?? {};
  const seatCount = Object.keys(seats).length;
  const allReady = seatCount >= 2 && Object.values(seats).every((s) => s.isReady);

  return (
    <div className="fixed inset-0 z-40 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="kpixel-panel w-full max-w-xl overflow-hidden">
        <div className="bg-halftone-orange px-6 py-4 flex items-center justify-between text-black">
          <h2 className="font-display font-bold text-xl tracking-tight">
            {activeCode ? `SALA ${activeCode}` : 'MULTIPLAYER ONLINE'}
          </h2>
          <button
            onClick={handleClose}
            className="p-1.5 rounded-xl bg-black/15 hover:bg-black/25"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {!isFirebaseConfigured && (
            <div className="p-4 rounded-2xl bg-amber-500/15 border border-amber-500/40 text-amber-200 text-xs leading-relaxed">
              <strong>Firebase não configurado:</strong> Preencha as variáveis{' '}
              <code>NEXT_PUBLIC_FIREBASE_*</code> no arquivo <code>.env.local</code> (ou nas
              Environment Variables da Vercel) para ativar salas online.
            </div>
          )}

          {error && (
            <div className="p-3 rounded-xl bg-red-600/20 border border-red-500/50 text-red-200 text-xs font-medium">
              {error}
            </div>
          )}

          {/* Visão 1: Criar ou Entrar em Sala */}
          {!activeCode && (
            <div className="space-y-5">
              <button
                disabled={loading || !isFirebaseConfigured}
                onClick={handleCreate}
                className="w-full py-4 rounded-2xl bg-halftone-orange hover:bg-kpixel-orangeHover disabled:opacity-40 text-black font-display font-bold text-base flex items-center justify-center gap-2 shadow-kpixel-glow transition-transform hover:scale-[1.01]"
              >
                <Plus className="w-5 h-5" /> CRIAR NOVA SALA
              </button>

              <div className="flex items-center gap-3 text-xs text-zinc-500">
                <div className="flex-1 h-px bg-kpixel-border" />
                <span>OU ENTRE COM CÓDIGO</span>
                <div className="flex-1 h-px bg-kpixel-border" />
              </div>

              <div className="flex gap-2">
                <input
                  type="text"
                  maxLength={5}
                  placeholder="EX: KPX92"
                  value={joinCodeInput}
                  onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                  className="flex-1 px-4 py-3 rounded-2xl bg-kpixel-bg border border-kpixel-border font-display font-bold text-lg tracking-widest uppercase text-center focus:outline-none focus:border-kpixel-orange"
                />
                <button
                  disabled={loading || !isFirebaseConfigured}
                  onClick={handleJoin}
                  className="px-6 py-3 rounded-2xl bg-kpixel-surfaceLight hover:bg-kpixel-orange hover:text-black disabled:opacity-40 font-display font-bold text-sm flex items-center gap-2 transition-colors"
                >
                  <LogIn className="w-4 h-4" /> ENTRAR
                </button>
              </div>
            </div>
          )}

          {/* Visão 2: Lobby da Sala Sincronizado */}
          {activeCode && room && (
            <div className="space-y-5">
              {/* Código e Botões de Convite */}
              <div className="flex flex-wrap items-center justify-between gap-2 p-3.5 rounded-2xl bg-kpixel-bg border border-kpixel-border">
                <div>
                  <div className="text-[11px] text-zinc-400 font-display uppercase">
                    Código da Sala
                  </div>
                  <div className="font-display font-black text-2xl tracking-widest text-kpixel-orange">
                    {activeCode}
                  </div>
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={() => handleCopy('code')}
                    className="px-3 py-2 rounded-xl bg-kpixel-surface hover:border-kpixel-orange border border-kpixel-border text-xs font-display font-semibold flex items-center gap-1.5"
                  >
                    {copiedType === 'code' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    Copiar Código
                  </button>
                  <button
                    onClick={() => handleCopy('link')}
                    className="px-3 py-2 rounded-xl bg-kpixel-surface hover:border-kpixel-orange border border-kpixel-border text-xs font-display font-semibold flex items-center gap-1.5"
                  >
                    {copiedType === 'link' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Link2 className="w-3.5 h-3.5" />}
                    Link
                  </button>
                </div>
              </div>

              {/* 4 Cadeiras da Mesa */}
              <div className="grid grid-cols-2 gap-3">
                {([0, 1, 2, 3] as const).map((idx) => {
                  const seat = seats[String(idx)];
                  return (
                    <div
                      key={idx}
                      className={`p-3.5 rounded-2xl border flex items-center justify-between ${
                        seat
                          ? 'bg-kpixel-bg border-kpixel-border'
                          : 'bg-kpixel-bg/40 border-dashed border-white/10'
                      }`}
                    >
                      {seat ? (
                        <>
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div
                              className="w-8 h-8 rounded-xl shrink-0"
                              style={{ backgroundColor: seat.avatar.primaryColor }}
                            />
                            <div className="truncate">
                              <div className="font-display font-bold text-sm truncate flex items-center gap-1.5">
                                {seat.name}
                                {seat.connected ? (
                                  <Wifi className="w-3 h-3 text-emerald-400 shrink-0" />
                                ) : (
                                  <WifiOff className="w-3 h-3 text-red-400 shrink-0" />
                                )}
                              </div>
                              <div className="text-[11px] text-zinc-400">
                                {seat.isHost ? 'Host' : seat.isBot ? 'Bot IA' : seat.isReady ? 'Pronto' : 'Aguardando...'}
                              </div>
                            </div>
                          </div>
                          {isHost && !seat.isHost && (
                            <button
                              onClick={() => kickSeat(activeCode, idx)}
                              className="p-1.5 rounded-lg hover:bg-red-600/20 text-zinc-400 hover:text-red-400"
                              title="Remover da cadeira"
                            >
                              <UserX className="w-4 h-4" />
                            </button>
                          )}
                        </>
                      ) : (
                        <span className="text-xs text-zinc-500 font-display">
                          Cadeira {idx + 1} vazia
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Ações do Lobby */}
              <div className="flex flex-wrap gap-2.5 pt-2">
                {isHost ? (
                  <>
                    {seatCount < 4 && (
                      <button
                        onClick={() => fillEmptySeatsWithBots(activeCode, seats)}
                        className="flex-1 py-3 rounded-xl bg-kpixel-surfaceLight hover:border-kpixel-orange border border-kpixel-border font-display font-bold text-xs flex items-center justify-center gap-2"
                      >
                        <Bot className="w-4 h-4 text-kpixel-orange" /> PREENCHER COM BOTS
                      </button>
                    )}
                    <button
                      disabled={!allReady}
                      onClick={() => pushGameStateToRoom(activeCode, { phase: 'playing' })}
                      className="flex-1 py-3 rounded-xl bg-halftone-orange disabled:opacity-40 text-black font-display font-bold text-sm flex items-center justify-center gap-2 shadow-kpixel-glow"
                    >
                      <Play className="w-4 h-4 fill-black" /> INICIAR PARTIDA
                    </button>
                  </>
                ) : (
                  <button
                    onClick={() =>
                      toggleSeatReady(activeCode, mySeatIndex, !seats[String(mySeatIndex)]?.isReady)
                    }
                    className={`w-full py-3.5 rounded-2xl font-display font-bold text-sm ${
                      seats[String(mySeatIndex)]?.isReady
                        ? 'bg-emerald-600 text-white'
                        : 'bg-halftone-orange text-black shadow-kpixel-glow'
                    }`}
                  >
                    {seats[String(mySeatIndex)]?.isReady ? 'ESTOU PRONTO ✓' : 'MARCAR COMO PRONTO'}
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
