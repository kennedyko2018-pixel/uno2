'use client';

import React from 'react';
import { motion } from 'framer-motion';
import {
  Play,
  Globe,
  BookOpen,
  Settings,
  Trophy,
  Flame,
  User,
  Users,
  Camera,
} from 'lucide-react';
import { useProfileStore } from '@/store/useProfileStore';
import { AVATAR_PRESETS } from '@/engine/deck';
import { soundFX } from '@/lib/audio';

interface HomeScreenProps {
  onOpenSolo: () => void;
  onOpenOnline: () => void;
  onOpenGroups: () => void;
  onOpenProfile: () => void;
  onOpenRules: () => void;
  onOpenSettings: () => void;
}

export function HomeScreen({
  onOpenSolo,
  onOpenOnline,
  onOpenGroups,
  onOpenProfile,
  onOpenRules,
  onOpenSettings,
}: HomeScreenProps) {
  const profile = useProfileStore();

  const currentAvatar =
    AVATAR_PRESETS.find((a) => a.id === profile.avatarId) ?? AVATAR_PRESETS[0];
  const savedGroupsCount = (profile.savedGroupCodes ?? []).length;

  return (
    <div className="fixed inset-0 z-10 flex flex-col justify-between p-6 md:p-10 pointer-events-none">
      {/* Header: Selo do Estúdio & Card de Perfil com Fotinha */}
      <div className="flex items-start justify-between gap-3 pointer-events-auto">
        <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-kpixel-surface/90 border border-kpixel-border backdrop-blur-md">
          <span className="w-2 h-2 rounded-full bg-kpixel-orange animate-pulse" />
          <span className="font-display text-xs font-bold tracking-widest uppercase text-zinc-300">
            K-PIXEL LAB STUDIO
          </span>
        </div>

        <button
          onClick={() => {
            soundFX.play('click');
            onOpenProfile();
          }}
          className="kpixel-panel px-3.5 py-2.5 flex items-center gap-3 hover:border-kpixel-orange/70 transition-all group"
          title="Editar perfil, apelido e fotinha"
        >
          <div className="relative shrink-0">
            {profile.photoUrl ? (
              <img
                src={profile.photoUrl}
                alt={profile.name}
                className="w-10 h-10 rounded-full object-cover border-2 border-kpixel-orange shadow-kpixel-glow"
              />
            ) : (
              <div
                className="w-10 h-10 rounded-full flex items-center justify-center font-display font-bold text-sm text-white border-2 border-white/20"
                style={{ backgroundColor: currentAvatar.primaryColor }}
              >
                <User className="w-5 h-5 text-white" />
              </div>
            )}
            <span className="absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full bg-kpixel-orange text-black flex items-center justify-center border border-kpixel-surface">
              <Camera className="w-2.5 h-2.5" />
            </span>
          </div>

          <div className="text-left">
            <div className="font-display font-bold text-sm leading-tight flex items-center gap-2">
              <span>{profile.name}</span>
              {!profile.isRegistered && (
                <span className="px-1.5 py-0.5 rounded bg-kpixel-orange/20 text-kpixel-orange text-[10px] font-black">
                  PERFIL
                </span>
              )}
            </div>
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
            K-
            <span className="text-kpixel-orange drop-shadow-[0_0_28px_rgba(255,107,0,0.45)]">
              UNO
            </span>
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
              onOpenGroups();
            }}
            className="w-full py-3.5 px-6 rounded-2xl kpixel-panel border-kpixel-orange/50 hover:border-kpixel-orange text-white font-display font-bold text-base flex items-center justify-between transition-all hover:scale-[1.02] active:scale-[0.98]"
          >
            <div className="flex items-center gap-2.5">
              <span>GRUPOS & RANKING</span>
              {savedGroupsCount > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-kpixel-orange text-black font-black text-[11px]">
                  {savedGroupsCount}
                </span>
              )}
            </div>
            <div className="flex items-center gap-1.5 text-kpixel-orange">
              <Users className="w-4 h-4" />
              <Trophy className="w-4 h-4" />
            </div>
          </button>

          <button
            onMouseEnter={() => soundFX.play('hover')}
            onClick={() => {
              soundFX.play('click');
              onOpenOnline();
            }}
            className="w-full py-3.5 px-6 rounded-2xl kpixel-panel hover:border-kpixel-orange text-white font-display font-bold text-base flex items-center justify-between transition-all hover:scale-[1.02] active:scale-[0.98]"
          >
            <span>SALA RÁPIDA ONLINE (CÓDIGO)</span>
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
