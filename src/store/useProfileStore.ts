import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { PlayerProfile } from '@/types/settings';

interface ProfileStore extends PlayerProfile {
  photoUrl: string | null;
  isRegistered: boolean;
  savedGroupCodes: string[];
  setName: (name: string) => void;
  setAvatarId: (avatarId: string) => void;
  setPhotoUrl: (photoUrl: string | null) => void;
  completeRegistration: (data: {
    name: string;
    avatarId: string;
    photoUrl?: string | null;
  }) => void;
  addSavedGroupCode: (code: string) => void;
  removeSavedGroupCode: (code: string) => void;
  recordGameResult: (won: boolean, cardsPlayedInMatch: number) => void;
}

export const useProfileStore = create<ProfileStore>()(
  persist(
    (set) => ({
      name: 'Jogador',
      avatarId: 'cyber_orange',
      photoUrl: null,
      isRegistered: false,
      savedGroupCodes: [],
      stats: {
        gamesPlayed: 0,
        wins: 0,
        currentStreak: 0,
        bestStreak: 0,
        cardsPlayed: 0,
      },
      setName: (name) => set({ name: name.trim() || 'Jogador' }),
      setAvatarId: (avatarId) => set({ avatarId }),
      setPhotoUrl: (photoUrl) => set({ photoUrl }),
      completeRegistration: ({ name, avatarId, photoUrl }) =>
        set((s) => ({
          name: name.trim() || 'Jogador',
          avatarId,
          photoUrl: photoUrl !== undefined ? photoUrl : s.photoUrl,
          isRegistered: true,
        })),
      addSavedGroupCode: (code) =>
        set((s) => {
          const clean = code.trim().toUpperCase();
          if (!clean || s.savedGroupCodes.includes(clean)) return s;
          return { savedGroupCodes: [clean, ...s.savedGroupCodes].slice(0, 12) };
        }),
      removeSavedGroupCode: (code) =>
        set((s) => ({
          savedGroupCodes: s.savedGroupCodes.filter((c) => c !== code.trim().toUpperCase()),
        })),
      recordGameResult: (won, cardsPlayedInMatch) =>
        set((s) => {
          const currentStreak = won ? s.stats.currentStreak + 1 : 0;
          return {
            stats: {
              gamesPlayed: s.stats.gamesPlayed + 1,
              wins: s.stats.wins + (won ? 1 : 0),
              currentStreak,
              bestStreak: Math.max(s.stats.bestStreak, currentStreak),
              cardsPlayed: s.stats.cardsPlayed + cardsPlayedInMatch,
            },
          };
        }),
    }),
    { name: 'kuno-profile-v1' }
  )
);
