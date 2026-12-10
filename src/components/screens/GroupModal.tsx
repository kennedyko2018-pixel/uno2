'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  X,
  Users,
  Trophy,
  PlusCircle,
  LogIn,
  Copy,
  Check,
  Link2,
  Zap,
  AlertCircle,
  Loader2,
  SlidersHorizontal,
  ChevronDown,
  ChevronUp,
  ArrowLeft,
  Crown,
  Trash2,
  RefreshCw,
} from 'lucide-react';
import { BotDifficulty, GameRules, RulePreset, TableTheme } from '@/types/game';
import { AVATAR_PRESETS, RULE_PRESETS } from '@/engine/deck';
import { getLocalPlayerUid, isFirebaseConfigured } from '@/lib/firebase';
import { RoomPlayer } from '@/lib/multiplayer';
import {
  cancelGroupCountdown,
  createPermanentGroup,
  fetchGroupSummary,
  GroupMember,
  joinPermanentGroup,
  markGroupMatchPlaying,
  PermanentGroupData,
  resetStaleGroupMatch,
  setGroupMemberReady,
  subscribeToGroup,
  tryStartGroupCountdown,
  updateGroupSettings,
} from '@/lib/groups';
import { useProfileStore } from '@/store/useProfileStore';
import { useGameStore } from '@/store/useGameStore';
import { soundFX } from '@/lib/audio';

interface GroupModalProps {
  initialCode?: string;
  initialTab?: 'lobby' | 'ranking';
  onClose: () => void;
}

interface SavedGroupCard {
  code: string;
  name: string;
  memberCount: number;
  readyCount: number;
  isPlaying: boolean;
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
    desc: 'Baixar várias cartas do mesmo número juntas',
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
    desc: '7 troca de mão; 0 gira todas as mãos',
  },
  {
    key: 'drawUntilPlayable',
    label: 'Comprar até ter jogável',
    desc: 'Compra seguidas até achar uma carta jogável',
  },
  {
    key: 'jumpIn',
    label: 'Cortar fora da vez (Jump-In)',
    desc: 'Jogar carta idêntica fora do turno',
  },
  {
    key: 'manualKunoCall',
    label: 'Gritar K-UNO obrigatório',
    desc: 'Quem esquecer com 1 carta leva +2 se denunciado',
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
  if (r.manualKunoCall) tags.push('Gritar K-UNO');
  return tags;
}

function getSeatOrder(humanCount: number, fillWithBots: boolean): (0 | 1 | 2 | 3)[] {
  if (!fillWithBots) {
    if (humanCount === 2) return [0, 2];
    if (humanCount === 3) return [0, 1, 3];
  }
  return [0, 1, 2, 3];
}

export function GroupModal({
  initialCode = '',
  initialTab = 'lobby',
  onClose,
}: GroupModalProps) {
  const profile = useProfileStore();
  const startOnlineHostMatch = useGameStore((s) => s.startOnlineHostMatch);
  const joinOnlineGuestMatch = useGameStore((s) => s.joinOnlineGuestMatch);

  const myUid = useMemo(() => getLocalPlayerUid(), []);
  const firebaseReady = isFirebaseConfigured();

  const normalizedInitialCode = initialCode.trim().toUpperCase();

  // Navegação quando não estamos dentro de um grupo
  const [entryTab, setEntryTab] = useState<'my_groups' | 'create' | 'join'>(
    normalizedInitialCode
      ? 'join'
      : profile.savedGroupCodes.length > 0
      ? 'my_groups'
      : 'create'
  );
  const [savedCards, setSavedCards] = useState<SavedGroupCard[]>([]);
  const [loadingSaved, setLoadingSaved] = useState(false);

  // Formulários criar / entrar
  const [newGroupName, setNewGroupName] = useState('');
  const [joinCodeInput, setJoinCodeInput] = useState(normalizedInitialCode);
  const [createRules, setCreateRules] = useState<GameRules>(RULE_PRESETS.kuno);
  const [showCreateCustomRules, setShowCreateCustomRules] = useState(false);
  const [createTheme, setCreateTheme] = useState<TableTheme>('kpixel_studio');
  const [createFillBots, setCreateFillBots] = useState(false);
  const [createBotDiff, setCreateBotDiff] = useState<BotDifficulty>('strategic');

  // Estado dentro do grupo ativo
  const [activeCode, setActiveCode] = useState<string | null>(null);
  const [groupData, setGroupData] = useState<PermanentGroupData | null>(null);
  const [groupTab, setGroupTab] = useState<'lobby' | 'ranking'>(initialTab);
  const [rankSortBy, setRankSortBy] = useState<'wins' | 'winRate'>('wins');
  const [showGroupRules, setShowGroupRules] = useState(false);

  const [countdownSec, setCountdownSec] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedMode, setCopiedMode] = useState<'code' | 'link' | null>(null);

  const hasEnteredMatchRef = useRef(false);
  const launchingMatchRef = useRef(false);
  const lastBeepSecRef = useRef<number | null>(null);
  const autoJoinedInitialRef = useRef(false);

  // Carrega resumo dos grupos salvos
  useEffect(() => {
    if (activeCode || !firebaseReady) return;
    if (profile.savedGroupCodes.length === 0) {
      setSavedCards([]);
      return;
    }

    let cancelled = false;
    setLoadingSaved(true);
    Promise.all(profile.savedGroupCodes.map((c) => fetchGroupSummary(c)))
      .then((results) => {
        if (cancelled) return;
        const valid: SavedGroupCard[] = results
          .filter((g): g is NonNullable<typeof g> => Boolean(g))
          .map((g) => {
            const list = Object.values(g.members ?? {});
            return {
              code: g.code,
              name: g.name,
              memberCount: list.length,
              readyCount: list.filter((m) => m.ready).length,
              isPlaying: g.activeMatch?.status === 'playing',
            };
          });
        setSavedCards(valid);
      })
      .finally(() => {
        if (!cancelled) setLoadingSaved(false);
      });

    return () => {
      cancelled = true;
    };
  }, [activeCode, firebaseReady, profile.savedGroupCodes]);

  // Se abriu com código de convite (?group=CODIGO ou botão Ranking), entra automaticamente
  useEffect(() => {
    if (!normalizedInitialCode || !firebaseReady || autoJoinedInitialRef.current) return;
    autoJoinedInitialRef.current = true;
    handleOpenGroupByCode(normalizedInitialCode);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [normalizedInitialCode, firebaseReady]);

  // Assina em tempo real o grupo aberto
  useEffect(() => {
    if (!activeCode) return;
    const unsub = subscribeToGroup(activeCode, (data) => {
      if (!data) {
        setError('Este grupo não foi encontrado.');
        setActiveCode(null);
        setGroupData(null);
        return;
      }
      setGroupData(data);
    });
    return () => unsub();
  }, [activeCode]);

  // Garante que ao fechar o modal sem entrar em partida, tira o "Pronto"
  useEffect(() => {
    return () => {
      if (activeCode && !hasEnteredMatchRef.current) {
        setGroupMemberReady(activeCode, myUid, false).catch(() => {});
      }
    };
  }, [activeCode, myUid]);

  const membersList = useMemo<GroupMember[]>(() => {
    if (!groupData) return [];
    return Object.values(groupData.members ?? {});
  }, [groupData]);

  const readyMembers = useMemo<GroupMember[]>(() => {
    return membersList
      .filter((m) => m.ready)
      .sort((a, b) => (a.readyAt ?? 0) - (b.readyAt ?? 0) || a.uid.localeCompare(b.uid));
  }, [membersList]);

  const myMember = groupData?.members?.[myUid] ?? null;
  const isMeReady = Boolean(myMember?.ready);

  // Coordenação automática SEM HOST FIXO
  useEffect(() => {
    if (!groupData) return;

    const activeMatch = groupData.activeMatch;

    if (
      activeMatch &&
      activeMatch.status === 'playing' &&
      !hasEnteredMatchRef.current &&
      activeMatch.coordinatorUid !== myUid &&
      activeMatch.participantUids.includes(myUid)
    ) {
      hasEnteredMatchRef.current = true;
      soundFX.play('special');
      joinOnlineGuestMatch(activeMatch.roomCode, undefined, groupData.code);
      onClose();
      return;
    }

    if (!activeMatch && readyMembers.length >= 2) {
      const electedLeaderUid = readyMembers[0].uid;
      if (electedLeaderUid === myUid) {
        const participants = readyMembers.slice(0, 4).map((m) => m.uid);
        tryStartGroupCountdown(groupData.code, myUid, participants).catch(() => {});
      }
      return;
    }

    if (
      activeMatch &&
      activeMatch.status === 'countdown' &&
      readyMembers.length < 2 &&
      activeMatch.coordinatorUid === myUid
    ) {
      cancelGroupCountdown(groupData.code, activeMatch.matchId).catch(() => {});
    }
  }, [groupData, readyMembers, myUid, joinOnlineGuestMatch, onClose]);

  // Cronômetro visual 3, 2, 1 + disparo da partida no 0
  useEffect(() => {
    const activeMatch = groupData?.activeMatch;
    if (!groupData || !activeMatch || activeMatch.status !== 'countdown') {
      setCountdownSec(null);
      lastBeepSecRef.current = null;
      launchingMatchRef.current = false;
      return;
    }

    const tick = () => {
      const remainingMs = activeMatch.countdownEndsAt - Date.now();
      const sec = Math.max(0, Math.ceil(remainingMs / 1000));
      setCountdownSec(sec);

      if (sec > 0 && sec <= 3 && lastBeepSecRef.current !== sec) {
        lastBeepSecRef.current = sec;
        soundFX.play('click');
      }

      if (
        remainingMs <= 0 &&
        activeMatch.coordinatorUid === myUid &&
        !launchingMatchRef.current
      ) {
        launchingMatchRef.current = true;

        const currentReady = Object.values(groupData.members ?? {})
          .filter((m) => m.ready)
          .sort((a, b) => (a.readyAt ?? 0) - (b.readyAt ?? 0) || a.uid.localeCompare(b.uid))
          .slice(0, 4);

        if (currentReady.length < 2) {
          launchingMatchRef.current = false;
          cancelGroupCountdown(groupData.code, activeMatch.matchId).catch(() => {});
          return;
        }

        const seatOrder = getSeatOrder(currentReady.length, groupData.fillWithBots);
        const roomPlayers: RoomPlayer[] = currentReady.map((m, idx) => ({
          uid: m.uid,
          name: m.name,
          avatarId: m.avatarId,
          photoUrl: m.photoUrl ?? null,
          seatIndex: seatOrder[idx] ?? (idx as 0 | 1 | 2 | 3),
          isHost: m.uid === myUid,
          joinedAt: m.readyAt ?? Date.now(),
        }));

        hasEnteredMatchRef.current = true;
        soundFX.play('special');

        startOnlineHostMatch({
          roomCode: activeMatch.roomCode,
          roomPlayers,
          rules: groupData.rules,
          tableTheme: groupData.tableTheme,
          fillWithBots: groupData.fillWithBots,
          botDifficulty: groupData.botDifficulty,
          groupCode: groupData.code,
          matchId: activeMatch.matchId,
        })
          .then(() =>
            markGroupMatchPlaying(
              groupData.code,
              activeMatch.matchId,
              roomPlayers.map((p) => p.uid)
            )
          )
          .then(() => {
            onClose();
          })
          .catch((err) => {
            hasEnteredMatchRef.current = false;
            launchingMatchRef.current = false;
            setError(err instanceof Error ? err.message : 'Erro ao iniciar partida do grupo.');
          });
      }
    };

    tick();
    const interval = setInterval(tick, 120);
    return () => clearInterval(interval);
  }, [groupData, myUid, startOnlineHostMatch, onClose]);

  const toggleCreateRuleFlag = (key: (typeof RULE_TOGGLES)[number]['key']) => {
    soundFX.play('click');
    setCreateRules((prev) => ({
      ...prev,
      preset: 'custom',
      [key]: !prev[key],
    }));
  };

  const handleOpenGroupByCode = async (codeToJoin: string) => {
    const clean = codeToJoin.trim().toUpperCase();
    if (clean.length < 4) {
      setError('Digite o código do grupo.');
      return;
    }
    setError(null);
    setLoading(true);
    try {
      soundFX.play('click');
      const { code, group } = await joinPermanentGroup(clean, {
        name: profile.name,
        avatarId: profile.avatarId,
        photoUrl: profile.photoUrl,
      });
      profile.addSavedGroupCode(code);
      setActiveCode(code);
      setGroupData(group);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível entrar no grupo.');
    } finally {
      setLoading(false);
    }
  };

  const handleCreateGroup = async () => {
    if (newGroupName.trim().length < 2) {
      setError('Escolha um nome para o grupo (ex: Online da UAI).');
      return;
    }
    setError(null);
    setLoading(true);
    try {
      soundFX.play('special');
      const { code, group } = await createPermanentGroup(
        newGroupName.trim(),
        {
          name: profile.name,
          avatarId: profile.avatarId,
          photoUrl: profile.photoUrl,
        },
        createRules,
        createTheme,
        createFillBots,
        createBotDiff
      );
      profile.addSavedGroupCode(code);
      setActiveCode(code);
      setGroupData(group);
      setGroupTab('lobby');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao criar grupo.');
    } finally {
      setLoading(false);
    }
  };

  const handleToggleReady = async () => {
    if (!groupData) return;
    if (groupData.activeMatch?.status === 'playing') return;
    soundFX.play('click');
    try {
      await setGroupMemberReady(groupData.code, myUid, !isMeReady);
    } catch {
      setError('Falha ao atualizar status de pronto.');
    }
  };

  const handleBackToGroupList = async () => {
    soundFX.play('click');
    if (activeCode && isMeReady) {
      await setGroupMemberReady(activeCode, myUid, false).catch(() => {});
    }
    setActiveCode(null);
    setGroupData(null);
    setError(null);
    setEntryTab('my_groups');
  };

  const handleClose = async () => {
    soundFX.play('click');
    if (activeCode && isMeReady && !hasEnteredMatchRef.current) {
      await setGroupMemberReady(activeCode, myUid, false).catch(() => {});
    }
    onClose();
  };

  const handleCopyCode = () => {
    if (!groupData) return;
    navigator.clipboard?.writeText(groupData.code).catch(() => {});
    setCopiedMode('code');
    soundFX.play('click');
    setTimeout(() => setCopiedMode(null), 1800);
  };

  const handleCopyInviteLink = () => {
    if (!groupData) return;
    const url = `${window.location.origin}?group=${groupData.code}`;
    navigator.clipboard?.writeText(url).catch(() => {});
    setCopiedMode('link');
    soundFX.play('click');
    setTimeout(() => setCopiedMode(null), 1800);
  };

  const handleUpdateGroupRuleFlag = (key: (typeof RULE_TOGGLES)[number]['key']) => {
    if (!groupData || groupData.activeMatch) return;
    soundFX.play('click');
    const updatedRules: GameRules = {
      ...groupData.rules,
      preset: 'custom',
      [key]: !groupData.rules[key],
    };
    updateGroupSettings(groupData.code, { rules: updatedRules }).catch(() => {});
  };

  const handleUpdateGroupMaxDraw = (limit: number) => {
    if (!groupData || groupData.activeMatch) return;
    soundFX.play('click');
    const updatedRules: GameRules = {
      ...groupData.rules,
      preset: 'custom',
      maxDrawLimit: limit,
    };
    updateGroupSettings(groupData.code, { rules: updatedRules }).catch(() => {});
  };

  const handleUpdateGroupPreset = (preset: Exclude<RulePreset, 'custom'>) => {
    if (!groupData || groupData.activeMatch) return;
    soundFX.play('click');
    updateGroupSettings(groupData.code, { rules: RULE_PRESETS[preset] }).catch(() => {});
  };

  const sortedRanking = useMemo(() => {
    return [...membersList].sort((a, b) => {
      const rateA = a.matches > 0 ? a.wins / a.matches : 0;
      const rateB = b.matches > 0 ? b.wins / b.matches : 0;

      if (rankSortBy === 'winRate') {
        if (rateB !== rateA) return rateB - rateA;
        if (b.wins !== a.wins) return b.wins - a.wins;
        return b.matches - a.matches;
      }

      if (b.wins !== a.wins) return b.wins - a.wins;
      if (rateB !== rateA) return rateB - rateA;
      return a.losses - b.losses;
    });
  }, [membersList, rankSortBy]);

  return (
    <div className="fixed inset-0 z-40 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="kpixel-panel w-full max-w-2xl overflow-hidden">
        {/* Cabeçalho */}
        <div className="bg-halftone-orange px-6 py-4 flex items-center justify-between text-black">
          <div className="flex items-center gap-2.5 min-w-0">
            {activeCode && (
              <button
                onClick={handleBackToGroupList}
                className="p-1.5 rounded-xl bg-black/15 hover:bg-black/25 shrink-0"
                title="Voltar para meus grupos"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            )}
            <h2 className="font-display font-bold text-xl tracking-tight flex items-center gap-2 truncate">
              <Trophy className="w-5 h-5 shrink-0" />
              <span className="truncate">
                {groupData ? groupData.name.toUpperCase() : 'GRUPOS & RANKING'}
              </span>
            </h2>
          </div>

          <button onClick={handleClose} className="p-1.5 rounded-xl bg-black/15 hover:bg-black/25">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5 max-h-[80vh] overflow-y-auto kpixel-scroll">
          {!firebaseReady && (
            <div className="p-4 rounded-2xl bg-rose-950/70 border border-rose-500/40 text-rose-200 text-xs flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
              <span>
                Firebase Realtime Database não está configurado. Verifique as variáveis de ambiente.
              </span>
            </div>
          )}

          {error && (
            <div className="p-3.5 rounded-xl bg-rose-950/70 border border-rose-500/50 text-rose-200 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
              <span>{error}</span>
            </div>
          )}

          {/* ================= VISÃO DENTRO DO GRUPO ================= */}
          {groupData ? (
            <div className="space-y-5">
              {/* Banner de Código Fixo Permanente */}
              <div className="p-4 rounded-2xl bg-kpixel-bg border border-kpixel-orange/40 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-[10px] uppercase tracking-wider text-zinc-400 font-display">
                    CÓDIGO PERMANENTE DO GRUPO
                  </div>
                  <div className="font-display font-black text-2xl sm:text-3xl tracking-[0.2em] text-kpixel-orange">
                    {groupData.code}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={handleCopyCode}
                    className="px-3.5 py-2 rounded-xl bg-kpixel-surfaceLight hover:border-kpixel-orange border border-kpixel-border font-display font-bold text-xs flex items-center gap-1.5"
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
                    className="px-3.5 py-2 rounded-xl bg-kpixel-surfaceLight hover:border-kpixel-orange border border-kpixel-border font-display font-bold text-xs flex items-center gap-1.5"
                  >
                    {copiedMode === 'link' ? (
                      <>
                        <Check className="w-4 h-4 text-emerald-400" /> LINK!
                      </>
                    ) : (
                      <>
                        <Link2 className="w-4 h-4 text-kpixel-orange" /> CONVIDAR
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Contagem Regressiva 3, 2, 1! */}
              {groupData.activeMatch?.status === 'countdown' && countdownSec !== null && (
                <div className="p-5 rounded-2xl bg-halftone-orange text-black text-center shadow-kpixel-glow space-y-1 animate-pulse">
                  <div className="text-xs font-display font-black uppercase tracking-widest">
                    PARTIDA INICIANDO EM
                  </div>
                  <div className="font-display font-black text-6xl leading-none">
                    {countdownSec > 0 ? countdownSec : 'VAI!'}
                  </div>
                  <div className="text-xs font-display font-bold">
                    {readyMembers.length} jogadores prontos na mesa!
                  </div>
                </div>
              )}

              {/* Aviso de partida em andamento */}
              {groupData.activeMatch?.status === 'playing' && (
                <div className="p-4 rounded-2xl bg-amber-950/40 border border-amber-500/40 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 text-xs text-amber-200 font-display font-semibold">
                    <Loader2 className="w-4 h-4 text-kpixel-orange animate-spin shrink-0" />
                    <span>Há uma partida rolando agora neste grupo.</span>
                  </div>
                  <button
                    onClick={() => {
                      soundFX.play('click');
                      resetStaleGroupMatch(groupData.code).catch(() => {});
                    }}
                    className="px-3 py-1.5 rounded-xl bg-kpixel-surfaceLight hover:border-kpixel-orange border border-white/15 text-[11px] font-display font-bold text-zinc-200 flex items-center gap-1.5"
                    title="Use se a partida anterior foi fechada sem terminar"
                  >
                    <RefreshCw className="w-3 h-3 text-kpixel-orange" /> LIBERAR MESA
                  </button>
                </div>
              )}

              {/* Abas: Mesa Rápida vs Ranking */}
              <div className="grid grid-cols-2 gap-2 p-1 rounded-2xl bg-kpixel-bg border border-kpixel-border">
                <button
                  onClick={() => {
                    soundFX.play('click');
                    setGroupTab('lobby');
                  }}
                  className={`py-2.5 rounded-xl font-display font-bold text-xs flex items-center justify-center gap-2 transition-colors ${
                    groupTab === 'lobby'
                      ? 'bg-kpixel-orange text-black'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  <Zap className="w-4 h-4" /> JOGAR ({readyMembers.length} PRONTOS)
                </button>
                <button
                  onClick={() => {
                    soundFX.play('click');
                    setGroupTab('ranking');
                  }}
                  className={`py-2.5 rounded-xl font-display font-bold text-xs flex items-center justify-center gap-2 transition-colors ${
                    groupTab === 'ranking'
                      ? 'bg-kpixel-orange text-black'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  <Trophy className="w-4 h-4" /> RANKING ({membersList.length})
                </button>
              </div>

              {groupTab === 'lobby' ? (
                <div className="space-y-4">
                  {/* Botão Principal: PRONTO (sem precisar de Host!) */}
                  <button
                    disabled={groupData.activeMatch?.status === 'playing'}
                    onClick={handleToggleReady}
                    className={`w-full py-4 rounded-2xl font-display font-black text-base flex items-center justify-center gap-2.5 transition-all disabled:opacity-40 ${
                      isMeReady
                        ? 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-lg'
                        : 'bg-halftone-orange hover:bg-kpixel-orangeHover text-black shadow-kpixel-glow hover:scale-[1.01]'
                    }`}
                  >
                    {isMeReady ? (
                      <>
                        <Check className="w-5 h-5" /> VOCÊ ESTÁ PRONTO! (CLIQUE PARA CANCELAR)
                      </>
                    ) : (
                      <>
                        <Zap className="w-5 h-5 fill-black" /> DAR PRONTO PARA JOGAR
                      </>
                    )}
                  </button>

                  <p className="text-center text-xs text-zinc-400">
                    Sem precisar de host: assim que <strong className="text-white">2 ou mais</strong>{' '}
                    membros derem pronto, a partida começa automaticamente em{' '}
                    <strong className="text-kpixel-orange">3, 2, 1</strong>!
                  </p>

                  {/* Resumo das regras ativas nesta partida (editáveis abaixo) */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    {summarizeRules(groupData.rules).map((tag) => (
                      <span
                        key={tag}
                        className="px-2.5 py-1 rounded-lg bg-kpixel-bg border border-white/10 text-[11px] font-display font-semibold text-zinc-300"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>

                  {/* Lista de membros do grupo e status de Pronto */}
                  <div className="space-y-2">
                    <div className="text-xs font-display uppercase tracking-wider text-zinc-400 flex items-center justify-between">
                      <span className="flex items-center gap-1.5">
                        <Users className="w-3.5 h-3.5 text-kpixel-orange" /> Membros do Grupo (
                        {membersList.length})
                      </span>
                      <span>Máx. 4 por mesa</span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {membersList
                        .slice()
                        .sort((a, b) => Number(b.ready) - Number(a.ready) || b.wins - a.wins)
                        .map((m) => {
                          const avatar =
                            AVATAR_PRESETS.find((a) => a.id === m.avatarId) ?? AVATAR_PRESETS[0];
                          return (
                            <div
                              key={m.uid}
                              className={`px-3.5 py-2.5 rounded-xl border flex items-center justify-between gap-2 ${
                                m.ready
                                  ? 'bg-emerald-950/35 border-emerald-500/60'
                                  : 'bg-kpixel-bg border-white/10'
                              }`}
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                {m.photoUrl ? (
                                  <img
                                    src={m.photoUrl}
                                    alt={m.name}
                                    className="w-9 h-9 rounded-full object-cover border-2 border-kpixel-orange/70 shrink-0"
                                  />
                                ) : (
                                  <div
                                    className="w-9 h-9 rounded-full flex items-center justify-center font-display font-bold text-xs text-white shrink-0"
                                    style={{ backgroundColor: avatar.primaryColor }}
                                  >
                                    {m.name.slice(0, 2).toUpperCase()}
                                  </div>
                                )}
                                <div className="min-w-0">
                                  <div className="font-display font-bold text-sm truncate flex items-center gap-1.5">
                                    <span>{m.name}</span>
                                    {m.uid === myUid && (
                                      <span className="text-[10px] text-kpixel-orange">(você)</span>
                                    )}
                                  </div>
                                  <div className="text-[11px] text-zinc-400">
                                    {m.wins}V • {m.losses}D ({m.matches} partidas)
                                  </div>
                                </div>
                              </div>

                              <span
                                className={`px-2.5 py-1 rounded-full font-display font-bold text-[10px] shrink-0 ${
                                  m.ready
                                    ? 'bg-emerald-500 text-black'
                                    : 'bg-white/5 text-zinc-400'
                                }`}
                              >
                                {m.ready ? 'PRONTO' : 'ESPERA'}
                              </span>
                            </div>
                          );
                        })}
                    </div>
                  </div>

                  {/* Configurações & Regras Editáveis a Qualquer Hora */}
                  <div className="rounded-2xl bg-kpixel-bg border border-kpixel-border overflow-hidden">
                    <button
                      type="button"
                      onClick={() => {
                        soundFX.play('click');
                        setShowGroupRules((v) => !v);
                      }}
                      className="w-full px-4 py-3 flex items-center justify-between text-xs font-display font-bold text-zinc-200 hover:text-kpixel-orange transition-colors"
                    >
                      <span className="flex items-center gap-2">
                        <SlidersHorizontal className="w-4 h-4 text-kpixel-orange" />
                        EDITAR REGRAS & MESA DA PRÓXIMA PARTIDA
                        {groupData.rules.preset === 'custom' && (
                          <span className="px-2 py-0.5 rounded-full bg-kpixel-orange/20 text-kpixel-orange text-[10px]">
                            PERSONALIZADO
                          </span>
                        )}
                      </span>
                      {showGroupRules ? (
                        <ChevronUp className="w-4 h-4" />
                      ) : (
                        <ChevronDown className="w-4 h-4" />
                      )}
                    </button>

                    {showGroupRules && (
                      <div className="px-4 pb-4 pt-2 space-y-3 border-t border-white/10">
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
                              disabled={Boolean(groupData.activeMatch)}
                              onClick={() => handleUpdateGroupPreset(key)}
                              className={`py-2 rounded-xl font-display font-bold text-xs uppercase border ${
                                groupData.rules.preset === key
                                  ? 'bg-kpixel-orange text-black border-kpixel-orange'
                                  : 'bg-kpixel-surface text-zinc-300 border-kpixel-border'
                              }`}
                            >
                              {label}
                            </button>
                          ))}
                        </div>

                        <div className="space-y-1.5">
                          {RULE_TOGGLES.map((item) => (
                            <label
                              key={item.key}
                              className="flex items-center justify-between gap-3 py-1 cursor-pointer"
                            >
                              <div>
                                <div className="text-xs font-display font-bold text-zinc-100">
                                  {item.label}
                                </div>
                                <div className="text-[11px] text-zinc-400">{item.desc}</div>
                              </div>
                              <input
                                type="checkbox"
                                disabled={Boolean(groupData.activeMatch)}
                                checked={Boolean(groupData.rules[item.key])}
                                onChange={() => handleUpdateGroupRuleFlag(item.key)}
                                className="w-4 h-4 accent-kpixel-orange shrink-0"
                              />
                            </label>
                          ))}

                          {groupData.rules.drawUntilPlayable && (
                            <div className="pt-2 border-t border-white/10 flex items-center justify-between gap-3">
                              <span className="text-xs text-zinc-300 font-display font-semibold">
                                Limite máximo de compras seguidas
                              </span>
                              <select
                                disabled={Boolean(groupData.activeMatch)}
                                value={groupData.rules.maxDrawLimit}
                                onChange={(e) => handleUpdateGroupMaxDraw(Number(e.target.value))}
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

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-white/10">
                          <div className="space-y-1">
                            <label className="text-[11px] font-display uppercase tracking-wider text-zinc-400">
                              Ambiente da Mesa
                            </label>
                            <select
                              disabled={Boolean(groupData.activeMatch)}
                              value={groupData.tableTheme}
                              onChange={(e) => {
                                soundFX.play('click');
                                updateGroupSettings(groupData.code, {
                                  tableTheme: e.target.value as TableTheme,
                                }).catch(() => {});
                              }}
                              className="w-full px-3 py-2 rounded-xl bg-kpixel-surface border border-kpixel-border text-xs text-white"
                            >
                              <option value="kpixel_studio">Estúdio K-Pixel</option>
                              <option value="classic_pub">Pub Clássico</option>
                              <option value="neon_arena">Neon Arena</option>
                            </select>
                          </div>

                          <div className="space-y-1">
                            <label className="text-[11px] font-display uppercase tracking-wider text-zinc-400">
                              Nível dos Bots (se ativados)
                            </label>
                            <select
                              disabled={Boolean(groupData.activeMatch)}
                              value={groupData.botDifficulty}
                              onChange={(e) => {
                                soundFX.play('click');
                                updateGroupSettings(groupData.code, {
                                  botDifficulty: e.target.value as BotDifficulty,
                                }).catch(() => {});
                              }}
                              className="w-full px-3 py-2 rounded-xl bg-kpixel-surface border border-kpixel-border text-xs text-white"
                            >
                              <option value="casual">Casual</option>
                              <option value="strategic">Estratégico</option>
                              <option value="master">Mestre</option>
                            </select>
                          </div>
                        </div>

                        <label className="flex items-center justify-between pt-2 border-t border-white/10 cursor-pointer">
                          <span className="text-xs font-display font-bold text-zinc-200">
                            Completar até 4 cadeiras com Bots
                          </span>
                          <input
                            type="checkbox"
                            disabled={Boolean(groupData.activeMatch)}
                            checked={groupData.fillWithBots}
                            onChange={() => {
                              soundFX.play('click');
                              updateGroupSettings(groupData.code, {
                                fillWithBots: !groupData.fillWithBots,
                              }).catch(() => {});
                            }}
                            className="w-4 h-4 accent-kpixel-orange"
                          />
                        </label>
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                /* ================= ABA DE RANKING DO GRUPO ================= */
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs font-display uppercase tracking-wider text-zinc-400">
                      Classificação Geral do Grupo
                    </div>
                    <div className="flex items-center gap-1.5 bg-kpixel-bg p-1 rounded-xl border border-kpixel-border">
                      <button
                        onClick={() => {
                          soundFX.play('click');
                          setRankSortBy('wins');
                        }}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-display font-bold ${
                          rankSortBy === 'wins'
                            ? 'bg-kpixel-orange text-black'
                            : 'text-zinc-400 hover:text-white'
                        }`}
                      >
                        Por Vitórias
                      </button>
                      <button
                        onClick={() => {
                          soundFX.play('click');
                          setRankSortBy('winRate');
                        }}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-display font-bold ${
                          rankSortBy === 'winRate'
                            ? 'bg-kpixel-orange text-black'
                            : 'text-zinc-400 hover:text-white'
                        }`}
                      >
                        Por Aproveit. (%)
                      </button>
                    </div>
                  </div>

                  {groupData.lastMatchSummary && (
                    <div className="px-4 py-2.5 rounded-xl bg-kpixel-orange/10 border border-kpixel-orange/30 text-xs text-zinc-200 flex items-center justify-between">
                      <span>
                        Última vitória:{' '}
                        <strong className="text-kpixel-orange">
                          {groupData.lastMatchSummary.winnerName}
                        </strong>
                      </span>
                      <span className="text-[11px] text-zinc-400">
                        {new Date(groupData.lastMatchSummary.finishedAt).toLocaleDateString('pt-BR')}
                      </span>
                    </div>
                  )}

                  <div className="overflow-x-auto rounded-2xl border border-kpixel-border bg-kpixel-bg">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-white/10 text-[10px] font-display uppercase tracking-wider text-zinc-400">
                          <th className="py-3 px-3">#</th>
                          <th className="py-3 px-2">Jogador</th>
                          <th className="py-3 px-2 text-center">Partidas</th>
                          <th className="py-3 px-2 text-center text-emerald-400">Vitórias</th>
                          <th className="py-3 px-2 text-center text-rose-400">Derrotas</th>
                          <th className="py-3 px-3 text-right text-kpixel-orange">%</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/5 text-sm">
                        {sortedRanking.map((m, idx) => {
                          const winRate =
                            m.matches > 0 ? Math.round((m.wins / m.matches) * 100) : 0;
                          const avatar =
                            AVATAR_PRESETS.find((a) => a.id === m.avatarId) ?? AVATAR_PRESETS[0];

                          return (
                            <tr
                              key={m.uid}
                              className={m.uid === myUid ? 'bg-kpixel-orange/10' : ''}
                            >
                              <td className="py-3 px-3 font-display font-black">
                                {idx === 0 && m.wins > 0 ? (
                                  <Crown className="w-4 h-4 text-amber-400" />
                                ) : (
                                  <span className="text-zinc-400 text-xs">{idx + 1}º</span>
                                )}
                              </td>
                              <td className="py-3 px-2">
                                <div className="flex items-center gap-2.5">
                                  {m.photoUrl ? (
                                    <img
                                      src={m.photoUrl}
                                      alt={m.name}
                                      className="w-8 h-8 rounded-full object-cover border border-kpixel-orange/60 shrink-0"
                                    />
                                  ) : (
                                    <div
                                      className="w-8 h-8 rounded-full flex items-center justify-center font-display font-bold text-xs text-white shrink-0"
                                      style={{ backgroundColor: avatar.primaryColor }}
                                    >
                                      {m.name.slice(0, 2).toUpperCase()}
                                    </div>
                                  )}
                                  <span className="font-display font-bold truncate max-w-[130px] sm:max-w-[180px]">
                                    {m.name}
                                  </span>
                                </div>
                              </td>
                              <td className="py-3 px-2 text-center font-display font-semibold text-zinc-300">
                                {m.matches}
                              </td>
                              <td className="py-3 px-2 text-center font-display font-black text-emerald-400">
                                {m.wins}
                              </td>
                              <td className="py-3 px-2 text-center font-display font-bold text-rose-400">
                                {m.losses}
                              </td>
                              <td className="py-3 px-3 text-right font-display font-black text-kpixel-orange">
                                {winRate}%
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          ) : (
            /* ================= TELA DE ENTRADA: MEUS GRUPOS / CRIAR / ENTRAR ================= */
            <div className="space-y-5">
              <div className="grid grid-cols-3 gap-2 p-1 rounded-2xl bg-kpixel-bg border border-kpixel-border">
                <button
                  onClick={() => {
                    soundFX.play('click');
                    setError(null);
                    setEntryTab('my_groups');
                  }}
                  className={`py-2.5 rounded-xl font-display font-bold text-xs flex items-center justify-center gap-1.5 transition-colors ${
                    entryTab === 'my_groups'
                      ? 'bg-kpixel-orange text-black'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  <Trophy className="w-3.5 h-3.5" /> MEUS GRUPOS
                </button>
                <button
                  onClick={() => {
                    soundFX.play('click');
                    setError(null);
                    setEntryTab('create');
                  }}
                  className={`py-2.5 rounded-xl font-display font-bold text-xs flex items-center justify-center gap-1.5 transition-colors ${
                    entryTab === 'create'
                      ? 'bg-kpixel-orange text-black'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  <PlusCircle className="w-3.5 h-3.5" /> CRIAR GRUPO
                </button>
                <button
                  onClick={() => {
                    soundFX.play('click');
                    setError(null);
                    setEntryTab('join');
                  }}
                  className={`py-2.5 rounded-xl font-display font-bold text-xs flex items-center justify-center gap-1.5 transition-colors ${
                    entryTab === 'join'
                      ? 'bg-kpixel-orange text-black'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  <LogIn className="w-3.5 h-3.5" /> ENTRAR
                </button>
              </div>

              {entryTab === 'my_groups' && (
                <div className="space-y-3">
                  {loadingSaved ? (
                    <div className="py-10 flex items-center justify-center gap-2 text-sm text-zinc-400">
                      <Loader2 className="w-4 h-4 text-kpixel-orange animate-spin" /> Carregando
                      grupos salvos...
                    </div>
                  ) : savedCards.length === 0 ? (
                    <div className="p-6 rounded-2xl bg-kpixel-bg border border-dashed border-white/15 text-center space-y-3">
                      <div className="font-display font-bold text-base text-white">
                        Você ainda não entrou em nenhum grupo
                      </div>
                      <p className="text-xs text-zinc-400">
                        Crie um grupo permanente para a sua galera (ex.: Online da UAI) com código
                        fixo, início rápido por Pronto e ranking salvo de vitórias e derrotas!
                      </p>
                      <div className="flex items-center justify-center gap-2 pt-1">
                        <button
                          onClick={() => setEntryTab('create')}
                          className="px-4 py-2.5 rounded-xl bg-kpixel-orange text-black font-display font-black text-xs"
                        >
                          CRIAR MEU GRUPO
                        </button>
                        <button
                          onClick={() => setEntryTab('join')}
                          className="px-4 py-2.5 rounded-xl bg-kpixel-surfaceLight border border-kpixel-border text-white font-display font-bold text-xs"
                        >
                          TENHO UM CÓDIGO
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {savedCards.map((g) => (
                        <div
                          key={g.code}
                          className="p-4 rounded-2xl bg-kpixel-bg border border-kpixel-border hover:border-kpixel-orange/70 transition-colors flex items-center justify-between gap-3"
                        >
                          <button
                            onClick={() => handleOpenGroupByCode(g.code)}
                            className="flex-1 text-left min-w-0"
                          >
                            <div className="flex items-center gap-2">
                              <span className="font-display font-black text-base text-white truncate">
                                {g.name}
                              </span>
                              <span className="px-2 py-0.5 rounded bg-kpixel-orange/20 text-kpixel-orange font-display font-bold text-[10px]">
                                {g.code}
                              </span>
                            </div>
                            <div className="text-xs text-zinc-400 mt-0.5 flex items-center gap-3">
                              <span>{g.memberCount} membros</span>
                              {g.readyCount > 0 && (
                                <span className="text-emerald-400 font-semibold">
                                  • {g.readyCount} prontos agora
                                </span>
                              )}
                              {g.isPlaying && (
                                <span className="text-amber-400 font-semibold">
                                  • Partida em andamento
                                </span>
                              )}
                            </div>
                          </button>

                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              onClick={() => handleOpenGroupByCode(g.code)}
                              className="px-3.5 py-2 rounded-xl bg-halftone-orange text-black font-display font-black text-xs"
                            >
                              ABRIR
                            </button>
                            <button
                              onClick={() => {
                                soundFX.play('click');
                                profile.removeSavedGroupCode(g.code);
                              }}
                              className="p-2 rounded-xl bg-kpixel-surface hover:bg-rose-600/20 text-zinc-500 hover:text-rose-400"
                              title="Remover da minha lista local"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {entryTab === 'create' && (
                <div className="space-y-4">
                  <div className="space-y-2">
                    <label className="text-xs font-display uppercase tracking-wider text-zinc-400">
                      Nome do Grupo Permanente
                    </label>
                    <input
                      type="text"
                      maxLength={28}
                      value={newGroupName}
                      onChange={(e) => setNewGroupName(e.target.value)}
                      placeholder="Ex: Online da UAI"
                      className="w-full px-4 py-3 rounded-2xl bg-kpixel-bg border border-kpixel-border focus:border-kpixel-orange outline-none font-display font-bold text-base text-white"
                    />
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-display uppercase tracking-wider text-zinc-400">
                        Regras Iniciais (editáveis a qualquer hora)
                      </label>
                      {createRules.preset === 'custom' && (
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
                            setCreateRules(RULE_PRESETS[key]);
                          }}
                          className={`py-2.5 rounded-xl font-display font-bold text-xs uppercase border transition-colors ${
                            createRules.preset === key
                              ? 'bg-kpixel-orange text-black border-kpixel-orange'
                              : 'bg-kpixel-bg text-zinc-300 border-kpixel-border hover:border-white/25'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Personalização individual das regras já na criação */}
                  <div className="rounded-2xl bg-kpixel-bg border border-kpixel-border overflow-hidden">
                    <button
                      type="button"
                      onClick={() => {
                        soundFX.play('click');
                        setShowCreateCustomRules((v) => !v);
                      }}
                      className="w-full px-4 py-3 flex items-center justify-between text-xs font-display font-bold text-zinc-200 hover:text-kpixel-orange transition-colors"
                    >
                      <span className="flex items-center gap-2">
                        <SlidersHorizontal className="w-4 h-4 text-kpixel-orange" />
                        PERSONALIZAR REGRAS DA PARTIDA
                      </span>
                      {showCreateCustomRules ? (
                        <ChevronUp className="w-4 h-4" />
                      ) : (
                        <ChevronDown className="w-4 h-4" />
                      )}
                    </button>

                    {showCreateCustomRules && (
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
                              checked={Boolean(createRules[item.key])}
                              onChange={() => toggleCreateRuleFlag(item.key)}
                              className="w-4 h-4 accent-kpixel-orange shrink-0"
                            />
                          </label>
                        ))}

                        {createRules.drawUntilPlayable && (
                          <div className="pt-2 border-t border-white/10 flex items-center justify-between gap-3">
                            <span className="text-xs text-zinc-300 font-display font-semibold">
                              Limite máximo de compras seguidas
                            </span>
                            <select
                              value={createRules.maxDrawLimit}
                              onChange={(e) =>
                                setCreateRules((prev) => ({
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
                    <div className="space-y-1.5">
                      <label className="text-xs font-display uppercase tracking-wider text-zinc-400">
                        Ambiente da Mesa
                      </label>
                      <select
                        value={createTheme}
                        onChange={(e) => setCreateTheme(e.target.value as TableTheme)}
                        className="w-full px-3 py-2.5 rounded-xl bg-kpixel-bg border border-kpixel-border text-sm text-white"
                      >
                        <option value="kpixel_studio">Estúdio K-Pixel</option>
                        <option value="classic_pub">Pub Clássico</option>
                        <option value="neon_arena">Neon Arena</option>
                      </select>
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-display uppercase tracking-wider text-zinc-400">
                        Nível dos Bots (se ativados)
                      </label>
                      <select
                        value={createBotDiff}
                        onChange={(e) => setCreateBotDiff(e.target.value as BotDifficulty)}
                        className="w-full px-3 py-2.5 rounded-xl bg-kpixel-bg border border-kpixel-border text-sm text-white"
                      >
                        <option value="casual">Casual</option>
                        <option value="strategic">Estratégico</option>
                        <option value="master">Mestre</option>
                      </select>
                    </div>
                  </div>

                  <label className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-kpixel-bg border border-kpixel-border cursor-pointer">
                    <span className="text-xs font-medium text-zinc-200">
                      Completar cadeiras livres com Bots (desligue para jogar só a galera)
                    </span>
                    <input
                      type="checkbox"
                      checked={createFillBots}
                      onChange={() => setCreateFillBots((v) => !v)}
                      className="w-4 h-4 accent-kpixel-orange shrink-0 ml-3"
                    />
                  </label>

                  <button
                    disabled={loading || !firebaseReady || newGroupName.trim().length < 2}
                    onClick={handleCreateGroup}
                    className="w-full py-3.5 rounded-2xl bg-halftone-orange hover:bg-kpixel-orangeHover disabled:opacity-40 text-black font-display font-black text-sm flex items-center justify-center gap-2 shadow-kpixel-glow"
                  >
                    {loading ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <PlusCircle className="w-4 h-4" />
                    )}
                    CRIAR GRUPO PERMANENTE
                  </button>
                </div>
              )}

              {entryTab === 'join' && (
                <div className="space-y-4">
                  <div className="space-y-2">
                    <label className="text-xs font-display uppercase tracking-wider text-zinc-400">
                      Código Permanente do Grupo
                    </label>
                    <input
                      type="text"
                      maxLength={6}
                      value={joinCodeInput}
                      onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                      placeholder="EX: UAI26X"
                      className="w-full px-4 py-3.5 rounded-2xl bg-kpixel-bg border border-kpixel-border focus:border-kpixel-orange outline-none font-display font-black text-2xl tracking-[0.25em] text-center text-white uppercase"
                    />
                  </div>

                  <button
                    disabled={loading || !firebaseReady || joinCodeInput.trim().length < 4}
                    onClick={() => handleOpenGroupByCode(joinCodeInput)}
                    className="w-full py-3.5 rounded-2xl bg-halftone-orange hover:bg-kpixel-orangeHover disabled:opacity-40 text-black font-display font-black text-sm flex items-center justify-center gap-2 shadow-kpixel-glow"
                  >
                    {loading ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <LogIn className="w-4 h-4" />
                    )}
                    ENTRAR NO GRUPO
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
