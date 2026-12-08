'use client';

import React, { useState } from 'react';
import { X, Volume2, VolumeX, Monitor, Gamepad2, Eye } from 'lucide-react';
import { useSettingsStore } from '@/store/useSettingsStore';
import { soundFX } from '@/lib/audio';

interface SettingsModalProps {
  onClose: () => void;
}

type TabKey = 'audio' | 'graphics' | 'gameplay' | 'accessibility';

export function SettingsModal({ onClose }: SettingsModalProps) {
  const [tab, setTab] = useState<TabKey>('audio');
  const settings = useSettingsStore();

  const tabs: { key: TabKey; label: string; icon: React.ReactNode }[] = [
    { key: 'audio', label: 'Áudio', icon: <Volume2 className="w-4 h-4" /> },
    { key: 'graphics', label: 'Gráficos 3D', icon: <Monitor className="w-4 h-4" /> },
    { key: 'gameplay', label: 'Jogabilidade', icon: <Gamepad2 className="w-4 h-4" /> },
    { key: 'accessibility', label: 'Acessibilidade', icon: <Eye className="w-4 h-4" /> },
  ];

  return (
    <div className="fixed inset-0 z-40 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="kpixel-panel w-full max-w-2xl overflow-hidden">
        {/* Header Laranja Halftone */}
        <div className="bg-halftone-orange px-6 py-4 flex items-center justify-between text-black">
          <h2 className="font-display font-bold text-xl tracking-tight">CONFIGURAÇÕES</h2>
          <button
            onClick={() => {
              soundFX.play('click');
              onClose();
            }}
            className="p-1.5 rounded-xl bg-black/15 hover:bg-black/25 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Abas */}
        <div className="flex border-b border-kpixel-border bg-kpixel-bgAlt px-4 pt-3 gap-2 overflow-x-auto">
          {tabs.map((t) => (
            <button
              key={t.key}
              onClick={() => {
                soundFX.play('click');
                setTab(t.key);
              }}
              className={`px-4 py-2.5 rounded-t-xl font-display font-semibold text-sm flex items-center gap-2 transition-colors ${
                tab === t.key
                  ? 'bg-kpixel-surface text-kpixel-orange border-t border-x border-kpixel-border'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              {t.icon}
              {t.label}
            </button>
          ))}
        </div>

        {/* Conteúdo da Aba */}
        <div className="p-6 space-y-5 max-h-[65vh] overflow-y-auto kpixel-scroll">
          {tab === 'audio' && (
            <>
              <div className="flex items-center justify-between p-3 rounded-2xl bg-kpixel-bg border border-kpixel-border">
                <span className="font-display font-semibold text-sm">Silenciar Tudo (Mute Rápido)</span>
                <button
                  onClick={settings.toggleMute}
                  className={`px-4 py-1.5 rounded-xl font-display font-bold text-xs flex items-center gap-2 ${
                    settings.audio.muted ? 'bg-red-600 text-white' : 'bg-kpixel-orange text-black'
                  }`}
                >
                  {settings.audio.muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                  {settings.audio.muted ? 'MUDO' : 'ATIVO'}
                </button>
              </div>

              {(
                [
                  ['masterVolume', 'Volume Geral'],
                  ['musicVolume', 'Música Ambiente'],
                  ['sfxVolume', 'Efeitos de Cartas'],
                  ['voiceVolume', 'Reações dos Personagens'],
                ] as const
              ).map(([key, label]) => (
                <div key={key} className="space-y-1.5">
                  <div className="flex justify-between text-sm">
                    <span className="text-zinc-300">{label}</span>
                    <span className="font-display font-bold text-kpixel-orange">
                      {Math.round(settings.audio[key] * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={settings.audio[key]}
                    onChange={(e) => settings.updateAudio({ [key]: parseFloat(e.target.value) })}
                    className="w-full accent-kpixel-orange"
                  />
                </div>
              ))}
            </>
          )}

          {tab === 'graphics' && (
            <>
              <div className="space-y-2">
                <span className="text-sm text-zinc-300 block">Qualidade 3D</span>
                <div className="grid grid-cols-3 gap-2">
                  {(['low', 'medium', 'high'] as const).map((q) => (
                    <button
                      key={q}
                      onClick={() => settings.updateGraphics({ quality: q })}
                      className={`py-2 rounded-xl font-display font-bold text-xs uppercase border ${
                        settings.graphics.quality === q
                          ? 'bg-kpixel-orange text-black border-kpixel-orange'
                          : 'bg-kpixel-bg text-zinc-300 border-kpixel-border'
                      }`}
                    >
                      {q === 'low' ? 'Baixo' : q === 'medium' ? 'Médio' : 'Alto'}
                    </button>
                  ))}
                </div>
              </div>

              {(
                [
                  ['dynamicShadows', 'Sombras Dinâmicas'],
                  ['tableReflections', 'Reflexos na Mesa'],
                  ['performanceMode', 'Modo Desempenho (60 FPS Estável)'],
                  ['dynamicCamera', 'Câmera Dinâmica'],
                ] as const
              ).map(([key, label]) => (
                <label
                  key={key}
                  className="flex items-center justify-between p-3 rounded-2xl bg-kpixel-bg border border-kpixel-border cursor-pointer"
                >
                  <span className="text-sm text-zinc-200">{label}</span>
                  <input
                    type="checkbox"
                    checked={settings.graphics[key]}
                    onChange={(e) => settings.updateGraphics({ [key]: e.target.checked })}
                    className="w-5 h-5 accent-kpixel-orange"
                  />
                </label>
              ))}
            </>
          )}

          {tab === 'gameplay' && (
            <>
              <div className="space-y-2">
                <span className="text-sm text-zinc-300 block">Velocidade dos Bots</span>
                <div className="grid grid-cols-3 gap-2">
                  {(['calm', 'realistic', 'dynamic'] as const).map((sp) => (
                    <button
                      key={sp}
                      onClick={() => settings.updateGameplay({ botSpeed: sp })}
                      className={`py-2 rounded-xl font-display font-bold text-xs uppercase border ${
                        settings.gameplay.botSpeed === sp
                          ? 'bg-kpixel-orange text-black border-kpixel-orange'
                          : 'bg-kpixel-bg text-zinc-300 border-kpixel-border'
                      }`}
                    >
                      {sp === 'calm' ? 'Calmo' : sp === 'realistic' ? 'Realista' : 'Dinâmico'}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <span className="text-sm text-zinc-300 block">Temporizador de Turno</span>
                <div className="grid grid-cols-4 gap-2">
                  {([0, 15, 20, 30] as const).map((sec) => (
                    <button
                      key={sec}
                      onClick={() => settings.updateGameplay({ turnTimer: sec })}
                      className={`py-2 rounded-xl font-display font-bold text-xs border ${
                        settings.gameplay.turnTimer === sec
                          ? 'bg-kpixel-orange text-black border-kpixel-orange'
                          : 'bg-kpixel-bg text-zinc-300 border-kpixel-border'
                      }`}
                    >
                      {sec === 0 ? 'OFF' : `${sec}s`}
                    </button>
                  ))}
                </div>
              </div>

              {(
                [
                  ['autoSortHand', 'Ordenação Automática da Mão'],
                  ['highlightPlayableCards', 'Dica Visual de Cartas Jogáveis'],
                ] as const
              ).map(([key, label]) => (
                <label
                  key={key}
                  className="flex items-center justify-between p-3 rounded-2xl bg-kpixel-bg border border-kpixel-border cursor-pointer"
                >
                  <span className="text-sm text-zinc-200">{label}</span>
                  <input
                    type="checkbox"
                    checked={settings.gameplay[key]}
                    onChange={(e) => settings.updateGameplay({ [key]: e.target.checked })}
                    className="w-5 h-5 accent-kpixel-orange"
                  />
                </label>
              ))}
            </>
          )}

          {tab === 'accessibility' && (
            <label className="flex items-center justify-between p-4 rounded-2xl bg-kpixel-bg border border-kpixel-border cursor-pointer">
              <div>
                <div className="font-display font-bold text-sm">Modo Daltônico</div>
                <div className="text-xs text-zinc-400 mt-0.5">
                  Exibe ícones distintos nos cantos de cada cor (círculo, triângulo, quadrado, estrela).
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings.accessibility.colorblindMode}
                onChange={(e) => settings.updateAccessibility({ colorblindMode: e.target.checked })}
                className="w-5 h-5 accent-kpixel-orange"
              />
            </label>
          )}
        </div>
      </div>
    </div>
  );
}
