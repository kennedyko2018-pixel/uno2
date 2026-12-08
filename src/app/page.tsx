'use client';

import React, { useState } from 'react';
import dynamic from 'next/dynamic';
import { useGameStore } from '@/store/useGameStore';
import { HomeScreen } from '@/components/screens/HomeScreen';
import { SettingsModal } from '@/components/screens/SettingsModal';
import { MatchSetupModal } from '@/components/screens/MatchSetupModal';
import { InGameHUD } from '@/components/hud/InGameHUD';

// Importação dinâmica do Canvas 3D para evitar SSR no Three.js
const KunoCanvas = dynamic(
  () => import('@/scene/KunoCanvas').then((mod) => mod.KunoCanvas),
  { ssr: false }
);

export default function HomePage() {
  const phase = useGameStore((s) => s.phase);
  const [showSoloSetup, setShowSoloSetup] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showRules, setShowRules] = useState(false);
  const [showOnlineLobby, setShowOnlineLobby] = useState(false);

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-kpixel-bg">
      {/* Cena 3D sempre ativa ao fundo */}
      <KunoCanvas />

      {/* Tela Inicial */}
      {phase === 'menu' && (
        <HomeScreen
          onOpenSolo={() => setShowSoloSetup(true)}
          onOpenOnline={() => setShowOnlineLobby(true)}
          onOpenRules={() => setShowRules(true)}
          onOpenSettings={() => setShowSettings(true)}
        />
      )}

      {/* HUD durante a partida */}
      <InGameHUD onOpenSettings={() => setShowSettings(true)} />

      {/* Modais */}
      {showSoloSetup && <MatchSetupModal onClose={() => setShowSoloSetup(false)} />}
      {showSettings && <SettingsModal onClose={() => setShowSettings(false)} />}

      {showRules && (
        <div className="fixed inset-0 z-40 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="kpixel-panel max-w-lg w-full p-6 space-y-4">
            <h2 className="font-display font-bold text-xl text-kpixel-orange">
              REGRAS & CARTAS EXCLUSIVAS K-UNO
            </h2>
            <ul className="space-y-2.5 text-sm text-zinc-300">
              <li><strong className="text-white">⌖ +4 Sniper:</strong> Escolhe qualquer jogador da mesa para comprar 4 cartas.</li>
              <li><strong className="text-white">⛨ K-Shield:</strong> Defende contra +2/+4 acumulados e reflete o golpe invertendo o sentido.</li>
              <li><strong className="text-white">❖ Descarte em Massa:</strong> Descarta todas as cartas da mesma cor da sua mão de uma só vez.</li>
              <li><strong className="text-white">Empilhamento & 7-0:</strong> Configuráveis livremente na tela de partida.</li>
            </ul>
            <button
              onClick={() => setShowRules(false)}
              className="w-full py-2.5 rounded-xl bg-kpixel-orange text-black font-display font-bold text-sm"
            >
              ENTENDIDO
            </button>
          </div>
        </div>
      )}

      {/* O Lobby Online será conectado na Fase 5 */}
      {showOnlineLobby && (
        <div className="fixed inset-0 z-40 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="kpixel-panel max-w-md w-full p-6 text-center space-y-4">
            <h2 className="font-display font-bold text-xl text-kpixel-orange">MULTIPLAYER ONLINE</h2>
            <p className="text-sm text-zinc-400">
              Conecte o módulo de Lobby da Fase 5 (`OnlineLobbyModal`) aqui.
            </p>
            <button
              onClick={() => setShowOnlineLobby(false)}
              className="px-6 py-2 rounded-xl bg-kpixel-orange text-black font-display font-bold text-sm"
            >
              FECHAR
            </button>
          </div>
        </div>
      )}
    </main>
  );
}
