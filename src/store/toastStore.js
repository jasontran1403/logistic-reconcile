import { create } from 'zustand';

let _id = 0;

export const useToastStore = create((set, get) => ({
  toasts: [],
  push(message, type = 'error') {
    const id = ++_id;
    set({ toasts: [...get().toasts, { id, message, type }] });
    // tu an sau 4.5s
    setTimeout(() => get().remove(id), 4500);
    return id;
  },
  remove(id) {
    set({ toasts: get().toasts.filter((t) => t.id !== id) });
  },
}));

// Helper dung o moi noi: toast.error('...'), toast.success('...')
export const toast = {
  error: (m) => useToastStore.getState().push(m, 'error'),
  success: (m) => useToastStore.getState().push(m, 'success'),
  info: (m) => useToastStore.getState().push(m, 'info'),
};
