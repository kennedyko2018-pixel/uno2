'use client';

import React, { useRef, useState } from 'react';
import {
  X,
  User,
  Camera,
  Trash2,
  Check,
  Trophy,
  Flame,
  Layers,
  Sparkles,
} from 'lucide-react';
import { AVATAR_PRESETS } from '@/engine/deck';
import { useProfileStore } from '@/store/useProfileStore';
import { soundFX } from '@/lib/audio';

interface ProfileModalProps {
  onClose: () => void;
}

/** Recorta ao centro e compacta a imagem em 128x128 JPEG leve para localStorage e Firebase */
function compressAvatarImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) {
      reject(new Error('Selecione um arquivo de imagem válido (JPG, PNG ou WebP).'));
      return;
    }

    const objectUrl = URL.createObjectURL(file);
    const img = new Image();

    img.onload = () => {
      try {
        const size = 128;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          throw new Error('Não foi possível processar a imagem.');
        }

        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;

        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.78);
        URL.revokeObjectURL(objectUrl);
        resolve(dataUrl);
      } catch (err) {
        URL.revokeObjectURL(objectUrl);
        reject(err instanceof Error ? err : new Error('Falha ao comprimir foto.'));
      }
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Não foi possível ler a imagem escolhida.'));
    };

    img.src = objectUrl;
  });
}

export function ProfileModal({ onClose }: ProfileModalProps) {
  const profile = useProfileStore();

  const [nameInput, setNameInput] = useState(profile.name === 'Jogador' ? '' : profile.name);
  const [selectedAvatarId, setSelectedAvatarId] = useState(profile.avatarId);
  const [photoPreview, setPhotoPreview] = useState<string | null>(profile.photoUrl);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [processingPhoto, setProcessingPhoto] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const selectedAvatar =
    AVATAR_PRESETS.find((a) => a.id === selectedAvatarId) ?? AVATAR_PRESETS[0];

  const losses = Math.max(0, profile.stats.gamesPlayed - profile.stats.wins);
  const winRate =
    profile.stats.gamesPlayed > 0
      ? Math.round((profile.stats.wins / profile.stats.gamesPlayed) * 100)
      : 0;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setPhotoError(null);
    setProcessingPhoto(true);
    try {
      const compressed = await compressAvatarImage(file);
      soundFX.play('click');
      setPhotoPreview(compressed);
    } catch (err) {
      setPhotoError(err instanceof Error ? err.message : 'Erro ao carregar foto.');
    } finally {
      setProcessingPhoto(false);
      e.target.value = '';
    }
  };

  const handleSave = () => {
    const cleanName = nameInput.trim();
    if (cleanName.length < 2) {
      setPhotoError('Digite um apelido com pelo menos 2 letras.');
      return;
    }
    soundFX.play('special');
    profile.completeRegistration({
      name: cleanName,
      avatarId: selectedAvatarId,
      photoUrl: photoPreview,
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="kpixel-panel w-full max-w-lg overflow-hidden">
        <div className="bg-halftone-orange px-6 py-4 flex items-center justify-between text-black">
          <h2 className="font-display font-bold text-xl tracking-tight flex items-center gap-2">
            <User className="w-5 h-5" />
            {profile.isRegistered ? 'MEU PERFIL K-UNO' : 'CRIAR PERFIL DE JOGADOR'}
          </h2>
          <button
            onClick={() => {
              soundFX.play('click');
              onClose();
            }}
            className="p-1.5 rounded-xl bg-black/15 hover:bg-black/25"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5 max-h-[78vh] overflow-y-auto kpixel-scroll">
          {/* Foto de Perfil + Apelido */}
          <div className="flex flex-col sm:flex-row items-center gap-5">
            <div className="relative group shrink-0">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="w-24 h-24 rounded-full border-4 border-kpixel-orange overflow-hidden flex items-center justify-center shadow-kpixel-glow relative transition-transform hover:scale-105"
                style={{ backgroundColor: selectedAvatar.primaryColor }}
                title="Alterar foto de perfil"
              >
                {photoPreview ? (
                  <img
                    src={photoPreview}
                    alt="Sua foto"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span className="font-display font-black text-2xl text-white">
                    {(nameInput.trim() || profile.name || 'KP').slice(0, 2).toUpperCase()}
                  </span>
                )}
                <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                  <Camera className="w-6 h-6 text-white" />
                </div>
              </button>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleFileChange}
                className="hidden"
              />

              {photoPreview && (
                <button
                  type="button"
                  onClick={() => {
                    soundFX.play('click');
                    setPhotoPreview(null);
                  }}
                  className="absolute -bottom-1 -right-1 p-1.5 rounded-full bg-rose-600 hover:bg-rose-500 text-white border-2 border-kpixel-surface shadow-lg"
                  title="Remover foto"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="flex-1 w-full space-y-2.5">
              <label className="text-xs font-display uppercase tracking-wider text-zinc-400">
                Seu Apelido na Mesa e Ranking
              </label>
              <input
                type="text"
                maxLength={18}
                value={nameInput}
                onChange={(e) => {
                  setPhotoError(null);
                  setNameInput(e.target.value);
                }}
                placeholder="Ex: Kennedy"
                className="w-full px-4 py-3 rounded-2xl bg-kpixel-bg border border-kpixel-border focus:border-kpixel-orange outline-none font-display font-bold text-base text-white"
              />
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={processingPhoto}
                  onClick={() => fileInputRef.current?.click()}
                  className="px-3 py-1.5 rounded-xl bg-kpixel-surfaceLight hover:border-kpixel-orange border border-kpixel-border text-xs font-display font-bold text-zinc-200 flex items-center gap-1.5"
                >
                  <Camera className="w-3.5 h-3.5 text-kpixel-orange" />
                  {processingPhoto
                    ? 'PROCESSANDO...'
                    : photoPreview
                    ? 'TROCAR FOTINHA'
                    : 'COLOCAR FOTINHA'}
                </button>
                <span className="text-[11px] text-zinc-500">Aparece na mesa e nos grupos</span>
              </div>
            </div>
          </div>

          {photoError && (
            <div className="px-3.5 py-2.5 rounded-xl bg-rose-950/70 border border-rose-500/50 text-rose-200 text-xs">
              {photoError}
            </div>
          )}

          {/* Personagem 3D */}
          <div className="space-y-2">
            <label className="text-xs font-display uppercase tracking-wider text-zinc-400 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-kpixel-orange" /> Personagem 3D na Mesa
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {AVATAR_PRESETS.map((preset) => {
                const active = preset.id === selectedAvatarId;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      soundFX.play('click');
                      setSelectedAvatarId(preset.id);
                    }}
                    className={`px-3 py-2.5 rounded-xl border text-left flex items-center gap-2.5 transition-all ${
                      active
                        ? 'bg-kpixel-orange/15 border-kpixel-orange text-white shadow-kpixel-glow'
                        : 'bg-kpixel-bg border-kpixel-border text-zinc-300 hover:border-white/25'
                    }`}
                  >
                    <span
                      className="w-6 h-6 rounded-full shrink-0 border-2 border-white/25"
                      style={{ backgroundColor: preset.primaryColor }}
                    />
                    <span className="font-display font-bold text-xs truncate">{preset.name}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Estatísticas do Jogador */}
          <div className="p-4 rounded-2xl bg-kpixel-bg border border-kpixel-border space-y-3">
            <div className="text-[11px] font-display uppercase tracking-wider text-zinc-400 flex items-center justify-between">
              <span className="flex items-center gap-1.5">
                <Trophy className="w-3.5 h-3.5 text-kpixel-orange" /> Seu Histórico Local
              </span>
              <span className="text-kpixel-orange font-bold">{winRate}% vitórias</span>
            </div>
            <div className="grid grid-cols-4 gap-2 text-center">
              <div className="p-2 rounded-xl bg-kpixel-surface/70 border border-white/5">
                <div className="font-display font-black text-lg text-white">
                  {profile.stats.gamesPlayed}
                </div>
                <div className="text-[10px] text-zinc-400">Partidas</div>
              </div>
              <div className="p-2 rounded-xl bg-kpixel-surface/70 border border-white/5">
                <div className="font-display font-black text-lg text-emerald-400">
                  {profile.stats.wins}
                </div>
                <div className="text-[10px] text-zinc-400">Vitórias</div>
              </div>
              <div className="p-2 rounded-xl bg-kpixel-surface/70 border border-white/5">
                <div className="font-display font-black text-lg text-rose-400">{losses}</div>
                <div className="text-[10px] text-zinc-400">Derrotas</div>
              </div>
              <div className="p-2 rounded-xl bg-kpixel-surface/70 border border-white/5">
                <div className="font-display font-black text-lg text-kpixel-orange flex items-center justify-center gap-0.5">
                  <Flame className="w-3.5 h-3.5" />
                  {profile.stats.bestStreak}
                </div>
                <div className="text-[10px] text-zinc-400">Seq. Máx</div>
              </div>
            </div>
            <div className="text-[11px] text-zinc-500 flex items-center gap-1.5">
              <Layers className="w-3 h-3 text-zinc-400" />
              Total de cartas jogadas: <strong className="text-zinc-300">{profile.stats.cardsPlayed}</strong>
            </div>
          </div>

          <button
            type="button"
            onClick={handleSave}
            className="w-full py-3.5 rounded-2xl bg-halftone-orange hover:bg-kpixel-orangeHover text-black font-display font-black text-sm flex items-center justify-center gap-2 shadow-kpixel-glow transition-transform hover:scale-[1.01]"
          >
            <Check className="w-4 h-4" />
            SALVAR PERFIL
          </button>
        </div>
      </div>
    </div>
  );
}
