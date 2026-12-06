import { create } from 'zustand';

function initialTheme() {
  const saved = localStorage.getItem('ddc-theme');
  if (saved === 'light' || saved === 'dark') return saved;
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function apply(theme) {
  const root = document.documentElement;
  root.classList.toggle('dark', theme === 'dark');
  localStorage.setItem('ddc-theme', theme);
}

export const useThemeStore = create((set, get) => ({
  theme: initialTheme(),
  init() {
    apply(get().theme);
  },
  toggle() {
    const next = get().theme === 'dark' ? 'light' : 'dark';
    apply(next);
    set({ theme: next });
  },
}));
