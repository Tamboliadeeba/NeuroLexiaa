import { create } from 'zustand';
import {
  setParentToken,
  clearParentToken,
  setChildToken,
  clearChildToken,
  register401Handler,
} from '../services/api';

type AuthStore = {
  // Parent auth
  parentToken: string | null;
  parentId: string | null;
  // Child auth
  childToken: string | null;
  childId: string | null;
  // Re-login flag (set when a 401 is received)
  needsReLogin: boolean;
  needsReLoginType: 'child' | 'parent' | null;
  // Actions
  loginParent: (token: string, parentId: string) => void;
  logoutParent: () => void;
  loginChild: (token: string, childId: string) => void;
  logoutChild: () => void;
  clearReLoginFlag: () => void;
};

export const useAuthStore = create<AuthStore>((set) => {
  // Register the 401 handler so it triggers needsReLogin
  register401Handler(() => {
    const childToken = sessionStorage.getItem('nl_child_token');
    set({
      needsReLogin: true,
      needsReLoginType: childToken ? 'child' : 'parent',
    });
  });

  return {
    parentToken: sessionStorage.getItem('nl_parent_token'),
    parentId: null,
    childToken: sessionStorage.getItem('nl_child_token'),
    childId: null,
    needsReLogin: false,
    needsReLoginType: null,

    loginParent: (token, parentId) => {
      setParentToken(token);
      set({ parentToken: token, parentId, needsReLogin: false });
    },
    logoutParent: () => {
      clearParentToken();
      set({ parentToken: null, parentId: null });
    },
    loginChild: (token, childId) => {
      setChildToken(token);
      set({ childToken: token, childId, needsReLogin: false });
    },
    logoutChild: () => {
      clearChildToken();
      set({ childToken: null, childId: null });
    },
    clearReLoginFlag: () => set({ needsReLogin: false, needsReLoginType: null }),
  };
});
