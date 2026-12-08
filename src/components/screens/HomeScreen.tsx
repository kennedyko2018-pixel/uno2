'use client';

import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { Play, Globe, BookOpen, Settings, Trophy, Flame, User } from 'lucide-react';
import { useProfileStore } from '@/store/useProfileStore';
import { AVATAR_PRESETS } from '@/engine/deck';
import { soundFX } from '@/lib/audio';

interface HomeScreenProps {
  onOpenSolo: () => void;
  onOpenOnline: () => void;
  onOpenRules: () => void;
  onOpenSettings: () => void;
}

export function HomeScreen({
  onOpenSolo,
  onOpenOnline,
  onOpenRules,
  onOpenSettings,
}: HomeScreenProps) {
  const profile = useProfileStore();
  const [editingProfile, setEditingProfile] = useState(false);

  const currentAvatar =
    AVATAR_PRESETS.find((a) => a.id === profile.avatarId) ?? AVATAR_PRESETS[0];

  return (
    <div className="fixed inset-0 z-10 flex flex-col justify-between p-6 md:p-10 pointer-events-none">
      {/* Header: Perfil Rápido & Estatísticas */}
      <div className="flex items-start justify-between pointer-events-auto">
        <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-kpixel-surface/90 border border-kpixel-border backdrop-blur-md">
          <span className="w-2 h-2 rounded-full bg-kpixel-orange animate-pulse" />
          <span className="font-display text-xs font-bold tracking-widest uppercase text-zinc-300">
            K-PIXEL LAB STUDIO
          </span>
        </div>

        <div className="relative">
          <button
            onClick={() => {
              soundFX.play('click');
              setEditingProfile((v) => !v);
            }}
            className="kpixel-panel px-4 py-2.5 flex items-center gap-3 hover:border-kpixel-orange/60 transition-all"
          >
            <div
              className="w-9 h-9 rounded-xl flex items-center justify-center font-display font-bold text-sm text-black"
              style={{ backgroundColor: currentAvatar.primaryColor }}
            >
              <User className="w-5 h-5 text-white" />
            </div>
            <div className="text-left">
              <div className="font-display font-bold text-sm leading-tight">{profile.name}</div>
              <div className="flex items-center gap-3 text-xs text-zinc-400 mt-0.5">
                <span className="flex items-center gap-1">
                  <Trophy className="w-3 h-3 text-kpixel-orange" /> {profile.stats.wins}
                </span>
                <span className="flex items-center gap-1">
                  <Flame className="w-3 h-3 text-amber-400" /> {profile.stats.currentStreak}
                </span>
              </div>
            </div>
          </button>

          {editingProfile && (
            <div className="absolute right-0 mt-2 w-72 kpixel-panel p-4 space-y-3 z-30">
              <label className="block text-xs font-display uppercase tracking-wider text-zinc-400">
                Seu Nome
              </label>
              <input
                type="text"
                maxLength={16}
                value={profile.name}
                onChange={(e) => profile.setName(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-kpixel-bg border border-kpixel-border text-sm focus:outline-none focus:border-kpixel-orange"
              />
              <label className="block text-xs font-display uppercase tracking-wider text-zinc-400">
                Avatar 3D
              </label>
              <div className="flex gap-2">
                {AVATAR_PRESETS.map((av) => (
                  <button
                    key={av.id}
                    onClick={() => {
                      soundFX.play('click');
                      profile.setAvatarId(av.id);
                    }}
                    className={`w-9 h-9 rounded-xl border-2 transition-transform hover:scale-110 ${
                      profile.avatarId === av.id ? 'border-white scale-110' : 'border-transparent'
                    }`}
                    style={{ backgroundColor: av.primaryColor }}
                    title={av.name}
                  />
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Centro: Logo K-UNO + Menu Principal */}
      <motion.div
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        className="max-w-md w-full pointer-events-auto my-auto space-y-6"
      >
        <div>
          <div className="inline-block px-3 py-1 rounded-lg bg-halftone-orange text-black font-display font-bold text-xs tracking-widest mb-2">
            EDIÇÃO DEFINITIVA 3D
          </div>
          <h1 className="font-display font-bold text-7xl md:text-8xl tracking-tighter leading-none">
            K-<span className="text-kpixel-orange drop-shadow-[0_0_28px_rgba(255,107,0,0.45)]">UNO</span>
          </h1>
          <p className="text-zinc-400 text-sm mt-2">
            Cartas PBR realistas, reações 3D e regras dinâmicas feitas para superar o clássico.
          </p>
        </div>

        <div className="flex flex-col gap-3">
          <button
            onMouseEnter={() => soundFX.play('hover')}
            onClick={() => {
              soundFX.play('click');
              onOpenSolo();
            }}
            className="w-full py-4 px-6 rounded-2xl bg-halftone-orange hover:bg-kpixel-orangeHover text-black font-display font-bold text-lg flex items-center justify-between shadow-kpixel-glow transition-all hover:scale-[1.02] active:scale-[0.98]"
          >
            <span>JOGAR SOLO (VS BOTS)</span>
            <Play className="w-5 h-5 fill-black" />
          </button>

          <button
            onMouseEnter={() => soundFX.play('hover')}
            onClick={() => {
              soundFX.play('click');
              onOpenOnline();
            }}
            className="w-full py-3.5 px-6 rounded-2xl kpixel-panel hover:border-kpixel-orange text-white font-display font-bold text-base flex items-center justify-between transition-all hover:scale-[1.02] active:scale-[0.98]"
          >
            <span>MULTIPLAYER ONLINE (COM CÓDIGO)</span>
            <Globe className="w-5 h-5 text-kpixel-orange" />
          </button>

          <div className="grid grid-cols-2 gap-3">
            <button
              onMouseEnter={() => soundFX.play('hover')}
              onClick={() => {
                soundFX.play('click');
                onOpenRules();
              }}
              className="py-3 px-4 rounded-2xl kpixel-panel hover:border-white/25 text-zinc-200 font-display font-semibold text-sm flex items-center justify-center gap-2 transition-all hover:scale-[1.02]"
            >
              <BookOpen className="w-4 h-4 text-kpixel-orange" />
              REGRAS
            </button>
            <button
              onMouseEnter={() => soundFX.play('hover')}
              onClick={() => {
                soundFX.play('click');
                onOpenSettings();
              }}
              className="py-3 px-4 rounded-2xl kpixel-panel hover:border-white/25 text-zinc-200 font-display font-semibold text-sm flex items-center justify-center gap-2 transition-all hover:scale-[1.02]"
            >
              <Settings className="w-4 h-4 text-kpixel-orange" />
              CONFIGURAÇÕES
            </button>
          </div>
        </div>
      </motion.div>

      <div className="text-xs text-zinc-500 font-display">
        © {new Date().getFullYear()} K-Pixel Lab • Web 3D Engine
      </div>
    </div>
  );
}
