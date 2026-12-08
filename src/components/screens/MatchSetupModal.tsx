'use client';

import React, { useState } from 'react';
import { X, Play, Users, Cpu, Sparkles } from 'lucide-react';
import { BotDifficulty, GameRules, RulePreset, TableTheme } from '@/types/game';
import { RULE_PRESETS } from '@/engine/deck';
import { useGameStore } from '@/store/useGameStore';
import { soundFX } from '@/lib/audio';

interface MatchSetupModalProps {
  onClose: () => void;
}

export function MatchSetupModal({ onClose }: MatchSetupModalProps) {
  const startMatch = useGameStore((s) => s.startMatch);

  const [playerCount, setPlayerCount] = useState<2 | 3 | 4>(4);
  const [botDifficulty, setBotDifficulty] = useState<BotDifficulty>('strategic');
  const [tableTheme, setTableTheme] = useState<TableTheme>('kpixel_studio');
  const [rules, setRules] = useState<GameRules>(RULE_PRESETS.kuno);

  const applyPreset = (preset: Exclude<RulePreset, 'custom'>) => {
    soundFX.play('click');
    setRules(RULE_PRESETS[preset]);
  };

  const toggleRule = (key: keyof Omit<GameRules, 'preset' | 'maxDrawLimit'>) => {
    setRules((prev) => ({ ...prev, preset: 'custom', [key]: !prev[key] }));
  };

  const handleStart = () => {
    soundFX.play('special');
    startMatch({ playerCount, botDifficulty, rules, tableTheme });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-40 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="kpixel-panel w-full max-w-2xl overflow-hidden">
        <div className="bg-halftone-orange px-6 py-4 flex items-center justify-between text-black">
          <h2 className="font-display font-bold text-xl tracking-tight">CONFIGURAR PARTIDA SOLO</h2>
          <button onClick={onClose} className="p-1.5 rounded-xl bg-black/15 hover:bg-black/25">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5 max-h-[72vh] overflow-y-auto kpixel-scroll">
          {/* Jogadores e Dificuldade */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <label className="text-xs font-display uppercase tracking-wider text-zinc-400 flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-kpixel-orange" /> Jogadores na Mesa
              </label>
              <div className="grid grid-cols-3 gap-2">
                {([2, 3, 4] as const).map((n) => (
                  <button
                    key={n}
                    onClick={() => setPlayerCount(n)}
                    className={`py-2.5 rounded-xl font-display font-bold text-sm border ${
                      playerCount === n
                        ? 'bg-kpixel-orange text-black border-kpixel-orange'
                        : 'bg-kpixel-bg text-zinc-300 border-kpixel-border'
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-display uppercase tracking-wider text-zinc-400 flex items-center gap-1.5">
                <Cpu className="w-3.5 h-3.5 text-kpixel-orange" /> Inteligência dos Bots
              </label>
              <div className="grid grid-cols-3 gap-2">
                {(['casual', 'strategic', 'master'] as const).map((diff) => (
                  <button
                    key={diff}
                    onClick={() => setBotDifficulty(diff)}
                    className={`py-2.5 rounded-xl font-display font-bold text-xs uppercase border ${
                      botDifficulty === diff
                        ? 'bg-kpixel-orange text-black border-kpixel-orange'
                        : 'bg-kpixel-bg text-zinc-300 border-kpixel-border'
                    }`}
                  >
                    {diff === 'casual' ? 'Casual' : diff === 'strategic' ? 'Estrat.' : 'Mestre'}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Presets de Regras */}
          <div className="space-y-2">
            <label className="text-xs font-display uppercase tracking-wider text-zinc-400 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-kpixel-orange" /> Presets de Regras
            </label>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  ['classic', 'Clássico'],
                  ['kuno', 'Modo K-UNO ★'],
                  ['chaos', 'Caos Total'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  onClick={() => applyPreset(key)}
                  className={`py-2.5 rounded-xl font-display font-bold text-xs uppercase border ${
                    rules.preset === key
                      ? 'bg-kpixel-orange text-black border-kpixel-orange'
                      : 'bg-kpixel-bg text-zinc-300 border-kpixel-border'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* Switches Individuais */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {(
              [
                ['enableKunoCards', 'Cartas Exclusivas K-UNO'],
                ['stacking', 'Empilhamento (+2/+4)'],
                ['sevenZero', 'Regra do 7-0'],
                ['drawUntilPlayable', 'Comprar até servir'],
                ['jumpIn', 'Corte fora do turno (Jump-In)'],
                ['manualKunoCall', 'Grito de K-UNO Manual'],
              ] as const
            ).map(([key, label]) => (
              <label
                key={key}
                className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-kpixel-bg border border-kpixel-border cursor-pointer"
              >
                <span className="text-xs font-medium text-zinc-200">{label}</span>
                <input
                  type="checkbox"
                  checked={rules[key]}
                  onChange={() => toggleRule(key)}
                  className="w-4 h-4 accent-kpixel-orange"
                />
              </label>
            ))}
          </div>

          {/* Tema da Mesa */}
          <div className="space-y-2">
            <label className="text-xs font-display uppercase tracking-wider text-zinc-400">
              Ambiente da Mesa 3D
            </label>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  ['kpixel_studio', 'Estúdio K-Pixel'],
                  ['classic_pub', 'Pub Clássico'],
                  ['neon_arena', 'Neon Arena'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  onClick={() => setTableTheme(key)}
                  className={`py-2 rounded-xl font-display font-bold text-xs border ${
                    tableTheme === key
                      ? 'bg-kpixel-orange text-black border-kpixel-orange'
                      : 'bg-kpixel-bg text-zinc-300 border-kpixel-border'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="p-4 bg-kpixel-bgAlt border-t border-kpixel-border flex justify-end">
          <button
            onClick={handleStart}
            className="px-8 py-3 rounded-2xl bg-halftone-orange hover:bg-kpixel-orangeHover text-black font-display font-bold text-base flex items-center gap-2 shadow-kpixel-glow transition-transform hover:scale-[1.02]"
          >
            <Play className="w-5 h-5 fill-black" /> INICIAR PARTIDA
          </button>
        </div>
      </div>
    </div>
  );
}
