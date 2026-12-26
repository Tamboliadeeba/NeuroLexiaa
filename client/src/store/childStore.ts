import { create } from 'zustand';

export type UnlockItem = {
  id: string;
  unlock_type: 'planet' | 'theme';
  unlock_key: string;
  unlocked_at: string;
};

export type GameProgressItem = {
  game_type: string;
  current_level: number;
  phase: number;
  best_stars?: number;
};

export type ChildProfile = {
  id: string;
  name: string;
  character_id: string | null;
  character_model_key: string | null;
  preferred_language: 'en' | 'hi';
  preferred_font: 'opendyslexic' | 'atkinson' | 'default';
  total_points: number;
  points_balance: number;
  total_stars: number;
  active_theme: string;
  unlocks: UnlockItem[];
  child_game_progress: GameProgressItem[];
};

type ChildStore = {
  profile: ChildProfile | null;
  setProfile: (profile: ChildProfile) => void;
  clearProfile: () => void;
  addUnlock: (unlock: UnlockItem) => void;
  updatePoints: (totalPoints: number, pointsBalance: number) => void;
  updateStars: (totalStars: number) => void;
  setActiveTheme: (theme: string) => void;
};

export const useChildStore = create<ChildStore>((set) => ({
  profile: null,
  setProfile: (profile) => set({ profile }),
  clearProfile: () => set({ profile: null }),
  addUnlock: (unlock) =>
    set((state) => ({
      profile: state.profile
        ? { ...state.profile, unlocks: [...state.profile.unlocks, unlock] }
        : null,
    })),
  updatePoints: (totalPoints, pointsBalance) =>
    set((state) => ({
      profile: state.profile
        ? { ...state.profile, total_points: totalPoints, points_balance: pointsBalance }
        : null,
    })),
  updateStars: (totalStars) =>
    set((state) => ({
      profile: state.profile
        ? { ...state.profile, total_stars: totalStars }
        : null,
    })),
  setActiveTheme: (theme) =>
    set((state) => ({
      profile: state.profile ? { ...state.profile, active_theme: theme } : null,
    })),
}));
