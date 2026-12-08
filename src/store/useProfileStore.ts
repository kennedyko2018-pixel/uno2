import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { PlayerProfile } from '@/types/settings';

interface ProfileStore extends PlayerProfile {
  setName: (name: string) => void;
  setAvatarId: (avatarId: string) => void;
  recordGameResult: (won: boolean, cardsPlayedInMatch: number) => void;
}

export const useProfileStore = create<ProfileStore>()(
  persist(
    (set) => ({
      name: 'Jogador',
      avatarId: 'cyber_orange',
      stats: {
        gamesPlayed: 0,
        wins: 0,
        currentStreak: 0,
        bestStreak: 0,
        cardsPlayed: 0,
      },
      setName: (name) => set({ name: name.trim() || 'Jogador' }),
      setAvatarId: (avatarId) => set({ avatarId }),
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
