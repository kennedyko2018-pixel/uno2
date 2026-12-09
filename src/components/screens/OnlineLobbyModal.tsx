'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  X,
  Globe,
  Copy,
  Check,
  Play,
  Users,
  Crown,
  LogIn,
  PlusCircle,
  AlertCircle,
  Loader2,
  SlidersHorizontal,
  ChevronDown,
  ChevronUp,
  Link2,
} from 'lucide-react';
import { BotDifficulty, GameRules, RulePreset, TableTheme } from '@/types/game';
import { AVATAR_PRESETS, RULE_PRESETS } from '@/engine/deck';
import { isFirebaseConfigured, getLocalPlayerUid } from '@/lib/firebase';
import {
  createOnlineRoom,
  joinOnlineRoom,
  leaveOnlineRoom,
  normalizeSyncedGameState,
  OnlineRoomData,
  subscribeToRoom,
} from '@/lib/multiplayer';
import { useProfileStore } from '@/store/useProfileStore';
import { useGameStore } from '@/store/useGameStore';
import { soundFX } from '@/lib/audio';

interface OnlineLobbyModalProps {
  initialCode?: string;
  onClose: () => void;
}

const RULE_TOGGLES: {
  key: keyof Pick<
    GameRules,
    | 'enableKunoCards'
    | 'enableSameNumberCombo'
    | 'enableNineRule'
    | 'stacking'
    | 'sevenZero'
    | 'drawUntilPlayable'
    | 'jumpIn'
    | 'manualKunoCall'
  >;
  label: string;
  desc: string;
}[] = [
  {
    key: 'enableKunoCards',
    label: 'Cartas Exclusivas K-UNO',
    desc: '+4 Sniper, K-Shield e Descarte em Massa',
  },
  {
    key: 'enableSameNumberCombo',
    label: 'Combo de Cartas Iguais',
    desc: 'Baixar várias cartas do mesmo número/símbolo juntas',
  },
  {
    key: 'enableNineRule',
    label: 'Regra do 9 (Bate na Mesa)',
    desc: 'Último a apertar o botão do 9 compra cartas',
  },
  {
    key: 'stacking',
    label: 'Empilhar +2 e +4',
    desc: 'Permite rebater compras acumuladas',
  },
  {
    key: 'sevenZero',
    label: 'Regra do 7-0',
    desc: '7 troca de mão com alguém; 0 gira todas as mãos',
  },
  {
    key: 'drawUntilPlayable',
    label: 'Comprar até ter jogável',
    desc: 'Compra cartas seguidas até achar uma que sirva',
  },
  {
    key: 'jumpIn',
    label: 'Cortar fora da vez (Jump-In)',
    desc: 'Jogar carta idêntica (cor + valor) a qualquer momento',
  },
  {
    key: 'manualKunoCall',
    label: 'Gritar K-UNO obrigatório',
    desc: 'Quem esquecer com 1 carta pode ser denunciado (+2)',
  },
];

function summarizeRules(r: GameRules): string[] {
  const tags: string[] = [];
  if (r.enableKunoCards) tags.push('Cartas K-UNO');
  if (r.enableSameNumberCombo) tags.push('Combos');
  if (r.enableNineRule) tags.push('Regra do 9');
  if (r.stacking) tags.push('Empilhar +2/+4');
  if (r.sevenZero) tags.push('7-0');
  if (r.drawUntilPlayable) tags.push(`Comprar até ${r.maxDrawLimit}`);
  if (r.jumpIn) tags.push('Corte (Jump-In)');
  return tags;
}

export function OnlineLobbyModal({ initialCode = '', onClose }: OnlineLobbyModalProps) {
  const profile = useProfileStore();
  const startOnlineHostMatch = useGameStore((s) => s.startOnlineHostMatch);
  const joinOnlineGuestMatch = useGameStore((s) => s.joinOnlineGuestMatch);

  const normalizedInitialCode = initialCode.trim().toUpperCase();

  const [tab, setTab] = useState<'create' | 'join'>(normalizedInitialCode ? 'join' : 'create');
  const [joinCodeInput, setJoinCodeInput] = useState(normalizedInitialCode);
  const [rules, setRules] = useState<GameRules>(RULE_PRESETS.kuno);
  const [showCustomRules, setShowCustomRules] = useState(false);
  const [tableTheme, setTableTheme] = useState<TableTheme>('kpixel_studio');
  const [fillWithBots, setFillWithBots] = useState(true);
  const [botDifficulty, setBotDifficulty] = useState<BotDifficulty>('strategic');

  const [roomCode, setRoomCode] = useState<string | null>(null);
  const [roomData, setRoomData] = useState<OnlineRoomData | null>(null);
  const [isHost, setIsHost] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedMode, setCopiedMode] = useState<'code' | 'link' | null>(null);

  const hasEnteredMatchRef = useRef(false);
  const firebaseReady = isFirebaseConfigured();

  useEffect(() => {
    if (!normalizedInitialCode) return;
    setTab('join');
    setJoinCodeInput((prev) => prev || normalizedInitialCode);
  }, [normalizedInitialCode]);

  useEffect(() => {
    if (!roomCode) return;

    const unsub = subscribeToRoom(roomCode, (data) => {
      if (!data) {
        if (!hasEnteredMatchRef.current) {
          setError('A sala foi encerrada pelo anfitrião.');
          setRoomCode(null);
          setRoomData(null);
          setIsHost(false);
        }
        return;
      }

      setRoomData(data);

      if (!isHost && data.status === 'playing' && data.gameState && !hasEnteredMatchRef.current) {
        hasEnteredMatchRef.current = true;
        soundFX.play('special');
        joinOnlineGuestMatch(roomCode, normalizeSyncedGameState(data.gameState));
        onClose();
      }
    });

    return () => unsub();
  }, [roomCode, isHost, joinOnlineGuestMatch, onClose]);

  const toggleRuleFlag = (key: (typeof RULE_TOGGLES)[number]['key']) => {
    soundFX.play('click');
    setRules((prev) => ({
      ...prev,
      preset: 'custom',
      [key]: !prev[key],
    }));
  };

  const handleClose = async () => {
    soundFX.play('click');
    if (roomCode && !hasEnteredMatchRef.current) {
      await leaveOnlineRoom(roomCode, getLocalPlayerUid(), isHost);
    }
    onClose();
  };

  const handleCreateRoom = async () => {
    setError(null);
    setLoading(true);
    try {
      soundFX.play('click');
      const { code } = await createOnlineRoom(
        profile.name,
        profile.avatarId,
        rules,
        tableTheme,
        profile.photoUrl
      );
      setIsHost(true);
      setRoomCode(code);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao criar sala online.');
    } finally {
      setLoading(false);
    }
  };

  const handleJoinRoom = async () => {
    const clean = joinCodeInput.trim().toUpperCase();
    if (clean.length < 4) {
      setError('Digite o código da sala.');
      return;
    }
    setError(null);
    setLoading(true);
    try {
      soundFX.play('click');
      const { code, room } = await joinOnlineRoom(
        clean,
        profile.name,
        profile.avatarId,
        profile.photoUrl
      );
      const myUid = getLocalPlayerUid();
      setIsHost(room.hostUid === myUid);
      setRoomCode(code);
      setRoomData(room);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível entrar na sala.');
    } finally {
      setLoading(false);
    }
  };

  const handleHostStartMatch = async () => {
    if (!roomCode || !roomData || !isHost) return;
    setError(null);
    setLoading(true);
    try {
      hasEnteredMatchRef.current = true;
      soundFX.play('special');
      const roomPlayers = Object.values(roomData.players ?? {});
      await startOnlineHostMatch({
        roomCode,
        roomPlayers,
        rules: roomData.rules ?? rules,
        tableTheme: roomData.tableTheme ?? tableTheme,
        fillWithBots,
        botDifficulty,
      });
      onClose();
    } catch (err) {
      hasEnteredMatchRef.current = false;
      setError(err instanceof Error ? err.message : 'Falha ao iniciar partida online.');
    } finally {
      setLoading(false);
    }
  };

  const handleCopyCode = () => {
    if (!roomCode) return;
    navigator.clipboard?.writeText(roomCode).catch(() => {});
    setCopiedMode('code');
    soundFX.play('click');
    setTimeout(() => setCopiedMode(null), 1800);
  };

  const handleCopyInviteLink = () => {
    if (!roomCode) return;
    const url = `${window.location.origin}?room=${roomCode}`;
    navigator.clipboard?.writeText(url).catch(() => {});
    setCopiedMode('link');
    soundFX.play('click');
    setTimeout(() => setCopiedMode(null), 1800);
  };

  const connectedPlayers = roomData
    ? Object.values(roomData.players ?? {}).sort((a, b) => a.seatIndex - b.seatIndex)
    : [];

  const activeRoomRules = roomData?.rules ?? rules;

  return (
    <div className="fixed inset-0 z-40 bg-black/75 flex items-center justify-center p-4">
      <div className="kpixel-panel w-full max-w-xl overflow-hidden">
        <div className="bg-halftone-orange px-6 py-4 flex items-center justify-between text-black">
          <h2 className="font-display font-bold text-xl tracking-tight flex items-center gap-2">
            <Globe className="w-5 h-5" /> MULTIPLAYER ONLINE
          </h2>
          <button onClick={handleClose} className="p-1.5 rounded-xl bg-black/15 hover:bg-black/25">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5 max-h-[78vh] overflow-y-auto kpixel-scroll">
          {!firebaseReady && (
            <div className="p-4 rounded-2xl bg-rose-950/70 border border-rose-500/40 text-rose-200 text-xs flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
              <div>
                Firebase Realtime Database não está configurado neste ambiente. Verifique as
                variáveis <code className="text-white">NEXT_PUBLIC_FIREBASE_*</code> na Vercel ou
                no <code className="text-white">.env.local</code>.
              </div>
            </div>
          )}

          {error && (
            <div className="p-3.5 rounded-xl bg-rose-950/70 border border-rose-500/50 text-rose-200 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
              <span>{error}</span>
            </div>
          )}

          {roomCode ? (
            <div className="space-y-5">
              <div className="p-4 rounded-2xl bg-kpixel-bg border border-kpixel-orange/40 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-[11px] uppercase tracking-wider text-zinc-400 font-display">
                    CÓDIGO DA SALA
                  </div>
                  <div className="font-display font-black text-3xl tracking-[0.2em] text-kpixel-orange">
                    {roomCode}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={handleCopyCode}
                    className="px-3.5 py-2.5 rounded-xl bg-kpixel-surfaceLight hover:border-kpixel-orange border border-kpixel-border font-display font-bold text-xs flex items-center gap-1.5"
                  >
                    {copiedMode === 'code' ? (
                      <>
                        <Check className="w-4 h-4 text-emerald-400" /> COPIADO!
                      </>
                    ) : (
                      <>
                        <Copy className="w-4 h-4 text-kpixel-orange" /> CÓDIGO
                      </>
                    )}
                  </button>
                  <button
                    onClick={handleCopyInviteLink}
                    className="px-3.5 py-2.5 rounded-xl bg-kpixel-surfaceLight hover:border-kpixel-orange border border-kpixel-border font-display font-bold text-xs flex items-center gap-1.5"
                  >
                    {copiedMode === 'link' ? (
                      <>
                        <Check className="w-4 h-4 text-emerald-400" /> LINK!
                      </>
                    ) : (
                      <>
                        <Link2 className="w-4 h-4 text-kpixel-orange" /> CONVITE
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Resumo das regras ativas na sala */}
              <div className="flex flex-wrap gap-1.5">
                {summarizeRules(activeRoomRules).map((tag) => (
                  <span
                    key={tag}
                    className="px-2.5 py-1 rounded-lg bg-kpixel-bg border border-white/10 text-[11px] font-display font-semibold text-zinc-300"
                  >
                    {tag}
                  </span>
                ))}
              </div>

              <div className="space-y-2.5">
                <div className="flex items-center justify-between text-xs font-display uppercase tracking-wider text-zinc-400">
                  <span className="flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5 text-kpixel-orange" /> Jogadores Conectados (
                    {connectedPlayers.length}/4)
                  </span>
                  <span>{isHost ? 'Você é o Host' : 'Aguardando Host...'}</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {([0, 1, 2, 3] as const).map((seat) => {
                    const p = connectedPlayers.find((cp) => cp.seatIndex === seat);
                    const avatar = p
                      ? AVATAR_PRESETS.find((a) => a.id === p.avatarId) ?? AVATAR_PRESETS[0]
                      : null;

                    return (
                      <div
                        key={seat}
                        className={`px-3.5 py-3 rounded-xl border flex items-center justify-between ${
                          p
                            ? 'bg-kpixel-bg border-white/15'
                            : 'bg-kpixel-bg/40 border-dashed border-white/10 text-zinc-500'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          {p?.photoUrl ? (
                            <img
                              src={p.photoUrl}
                              alt={p.name}
                              className="w-8 h-8 rounded-full object-cover border border-kpixel-orange/60 shrink-0"
                            />
                          ) : (
                            <div
                              className="w-8 h-8 rounded-full flex items-center justify-center font-display font-bold text-xs text-white shrink-0"
                              style={{ backgroundColor: avatar ? avatar.primaryColor : '#272730' }}
                            >
                              {p ? p.name.slice(0, 2).toUpperCase() : seat + 1}
                            </div>
                          )}
                          <div className="truncate">
                            <div className="text-sm font-display font-bold truncate">
                              {p ? p.name : fillWithBots ? 'Bot (Auto)' : 'Vaga Livre'}
                            </div>
                            <div className="text-[10px] text-zinc-400">Cadeira {seat + 1}</div>
                          </div>
                        </div>
                        {p?.isHost && <Crown className="w-4 h-4 text-kpixel-orange shrink-0" />}
                      </div>
                    );
                  })}
                </div>
              </div>

              {isHost ? (
                <div className="space-y-3 pt-1">
                  <label className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-kpixel-bg border border-kpixel-border cursor-pointer">
                    <span className="text-xs font-medium text-zinc-200">
                      Completar cadeiras vazias com Bots
                    </span>
                    <input
                      type="checkbox"
                      checked={fillWithBots}
                      onChange={() => setFillWithBots((v) => !v)}
                      className="w-4 h-4 accent-kpixel-orange"
                    />
                  </label>

                  <button
                    disabled={loading || (!fillWithBots && connectedPlayers.length < 2)}
                    onClick={handleHostStartMatch}
                    className="w-full py-3.5 rounded-2xl bg-halftone-orange hover:bg-kpixel-orangeHover disabled:opacity-40 text-black font-display font-black text-base flex items-center justify-center gap-2 shadow-kpixel-glow transition-transform hover:scale-[1.01]"
                  >
                    {loading ? (
                      <Loader2 className="w-5 h-5 animate-spin" />
                    ) : (
                      <Play className="w-5 h-5 fill-black" />
                    )}
                    INICIAR PARTIDA ONLINE
                  </button>
                </div>
              ) : (
                <div className="p-4 rounded-2xl bg-kpixel-bg border border-kpixel-border text-center flex items-center justify-center gap-2.5 text-sm text-zinc-300 font-display">
                  <Loader2 className="w-4 h-4 text-kpixel-orange animate-spin" />
                  <span>Aguardando o Host iniciar a partida...</span>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-5">
              <div className="grid grid-cols-2 gap-2 p-1 rounded-2xl bg-kpixel-bg border border-kpixel-border">
                <button
                  onClick={() => {
                    soundFX.play('click');
                    setError(null);
                    setTab('create');
                  }}
                  className={`py-2.5 rounded-xl font-display font-bold text-xs flex items-center justify-center gap-2 transition-colors ${
                    tab === 'create'
                      ? 'bg-kpixel-orange text-black'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  <PlusCircle className="w-4 h-4" /> CRIAR SALA
                </button>
                <button
                  onClick={() => {
                    soundFX.play('click');
                    setError(null);
                    setTab('join');
                  }}
                  className={`py-2.5 rounded-xl font-display font-bold text-xs flex items-center justify-center gap-2 transition-colors ${
                    tab === 'join'
                      ? 'bg-kpixel-orange text-black'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  <LogIn className="w-4 h-4" /> ENTRAR COM CÓDIGO
                </button>
              </div>

              {tab === 'create' ? (
                <div className="space-y-4">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-display uppercase tracking-wider text-zinc-400">
                        Preset de Regras
                      </label>
                      {rules.preset === 'custom' && (
                        <span className="px-2 py-0.5 rounded-full bg-kpixel-orange/20 text-kpixel-orange font-display font-bold text-[10px]">
                          PERSONALIZADO
                        </span>
                      )}
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      {(
                        [
                          ['classic', 'Clássico'],
                          ['kuno', 'Modo K-UNO ★'],
                          ['chaos', 'Caos Total'],
                        ] as [Exclude<RulePreset, 'custom'>, string][]
                      ).map(([key, label]) => (
                        <button
                          key={key}
                          onClick={() => {
                            soundFX.play('click');
                            setRules(RULE_PRESETS[key]);
                          }}
                          className={`py-2.5 rounded-xl font-display font-bold text-xs uppercase border transition-colors ${
                            rules.preset === key
                              ? 'bg-kpixel-orange text-black border-kpixel-orange'
                              : 'bg-kpixel-bg text-zinc-300 border-kpixel-border hover:border-white/25'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Personalização individual das regras */}
                  <div className="rounded-2xl bg-kpixel-bg border border-kpixel-border overflow-hidden">
                    <button
                      type="button"
                      onClick={() => {
                        soundFX.play('click');
                        setShowCustomRules((v) => !v);
                      }}
                      className="w-full px-4 py-3 flex items-center justify-between text-xs font-display font-bold text-zinc-200 hover:text-kpixel-orange transition-colors"
                    >
                      <span className="flex items-center gap-2">
                        <SlidersHorizontal className="w-4 h-4 text-kpixel-orange" />
                        PERSONALIZAR REGRAS DA PARTIDA
                      </span>
                      {showCustomRules ? (
                        <ChevronUp className="w-4 h-4" />
                      ) : (
                        <ChevronDown className="w-4 h-4" />
                      )}
                    </button>

                    {showCustomRules && (
                      <div className="px-4 pb-4 pt-1 space-y-2 border-t border-white/10">
                        {RULE_TOGGLES.map((item) => (
                          <label
                            key={item.key}
                            className="flex items-center justify-between gap-3 py-1.5 cursor-pointer"
                          >
                            <div>
                              <div className="text-xs font-display font-bold text-zinc-100">
                                {item.label}
                              </div>
                              <div className="text-[11px] text-zinc-400">{item.desc}</div>
                            </div>
                            <input
                              type="checkbox"
                              checked={Boolean(rules[item.key])}
                              onChange={() => toggleRuleFlag(item.key)}
                              className="w-4 h-4 accent-kpixel-orange shrink-0"
                            />
                          </label>
                        ))}

                        {rules.drawUntilPlayable && (
                          <div className="pt-2 border-t border-white/10 flex items-center justify-between gap-3">
                            <span className="text-xs text-zinc-300 font-display font-semibold">
                              Limite máximo de compras seguidas
                            </span>
                            <select
                              value={rules.maxDrawLimit}
                              onChange={(e) =>
                                setRules((prev) => ({
                                  ...prev,
                                  preset: 'custom',
                                  maxDrawLimit: Number(e.target.value),
                                }))
                              }
                              className="px-2.5 py-1.5 rounded-lg bg-kpixel-surface border border-kpixel-border text-xs text-white"
                            >
                              {[3, 5, 8, 12].map((n) => (
                                <option key={n} value={n}>
                                  {n} cartas
                                </option>
                              ))}
                            </select>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-2">
                      <label className="text-xs font-display uppercase tracking-wider text-zinc-400">
                        Ambiente da Mesa
                      </label>
                      <select
                        value={tableTheme}
                        onChange={(e) => setTableTheme(e.target.value as TableTheme)}
                        className="w-full px-3 py-2.5 rounded-xl bg-kpixel-bg border border-kpixel-border text-sm text-white"
                      >
                        <option value="kpixel_studio">Estúdio K-Pixel</option>
                        <option value="classic_pub">Pub Clássico</option>
                        <option value="neon_arena">Neon Arena</option>
                      </select>
                    </div>

                    <div className="space-y-2">
                      <label className="text-xs font-display uppercase tracking-wider text-zinc-400">
                        Nível dos Bots (se houver)
                      </label>
                      <select
                        value={botDifficulty}
                        onChange={(e) => setBotDifficulty(e.target.value as BotDifficulty)}
                        className="w-full px-3 py-2.5 rounded-xl bg-kpixel-bg border border-kpixel-border text-sm text-white"
                      >
                        <option value="casual">Casual</option>
                        <option value="strategic">Estratégico</option>
                        <option value="master">Mestre</option>
                      </select>
                    </div>
                  </div>

                  <button
                    disabled={loading || !firebaseReady}
                    onClick={handleCreateRoom}
                    className="w-full py-3.5 rounded-2xl bg-halftone-orange hover:bg-kpixel-orangeHover disabled:opacity-40 text-black font-display font-black text-sm flex items-center justify-center gap-2 shadow-kpixel-glow"
                  >
                    {loading ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <PlusCircle className="w-4 h-4" />
                    )}
                    GERAR CÓDIGO DA SALA
                  </button>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="space-y-2">
                    <label className="text-xs font-display uppercase tracking-wider text-zinc-400">
                      Código de 6 caracteres
                    </label>
                    <input
                      type="text"
                      maxLength={6}
                      value={joinCodeInput}
                      onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                      placeholder="EX: K7P9XM"
                      className="w-full px-4 py-3.5 rounded-2xl bg-kpixel-bg border border-kpixel-border focus:border-kpixel-orange outline-none font-display font-black text-2xl tracking-[0.25em] text-center text-white uppercase"
                    />
                  </div>

                  <button
                    disabled={loading || !firebaseReady || joinCodeInput.trim().length < 4}
                    onClick={handleJoinRoom}
                    className="w-full py-3.5 rounded-2xl bg-halftone-orange hover:bg-kpixel-orangeHover disabled:opacity-40 text-black font-display font-black text-sm flex items-center justify-center gap-2 shadow-kpixel-glow"
                  >
                    {loading ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <LogIn className="w-4 h-4" />
                    )}
                    ENTRAR NA SALA
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
