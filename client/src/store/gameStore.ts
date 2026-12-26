import { create } from 'zustand';

export type GameKey = 'trip-to-space' | 'echo-galaxy' | 'astrotales' | 'word-orbit' | 'math-mission';

type GameStore = {
  selectedGame: GameKey | null;
  lastSpokenLine: string | null;
  setSelectedGame: (game: GameKey | null) => void;
  setLastSpokenLine: (line: string) => void;
};

export const useGameStore = create<GameStore>((set) => ({
  selectedGame: null,
  lastSpokenLine: null,
  setSelectedGame: (game) => set({ selectedGame: game }),
  setLastSpokenLine: (line) => set({ lastSpokenLine: line }),
}));
