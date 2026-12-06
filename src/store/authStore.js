import { create } from 'zustand';
import { api } from '../lib/api';

const TKEY = 'ddc_token';
const UKEY = 'ddc_user';

function loadUser() {
  try { return JSON.parse(localStorage.getItem(UKEY) || 'null'); } catch { return null; }
}

export const useAuthStore = create((set) => ({
  token: localStorage.getItem(TKEY) || null,
  user: loadUser(),

  isAuthed: () => !!localStorage.getItem(TKEY),
  isAdmin: () => loadUser()?.role === 'ADMIN',

  async login(username, password) {
    const r = await api.authLogin(username, password);
    localStorage.setItem(TKEY, r.token);
    localStorage.setItem(UKEY, JSON.stringify(r.user));
    set({ token: r.token, user: r.user });
    return r.user;
  },

  async register(payload) {
    const r = await api.authRegister(payload);
    localStorage.setItem(TKEY, r.token);
    localStorage.setItem(UKEY, JSON.stringify(r.user));
    set({ token: r.token, user: r.user });
    return r.user;
  },

  logout() {
    localStorage.removeItem(TKEY);
    localStorage.removeItem(UKEY);
    set({ token: null, user: null });
  },
}));

// Helpers dung ngoai component (api.js)
export const getToken = () => localStorage.getItem(TKEY);
export function forceLogout() {
  localStorage.removeItem(TKEY);
  localStorage.removeItem(UKEY);
  if (!location.pathname.startsWith('/login')) location.href = '/login';
}
