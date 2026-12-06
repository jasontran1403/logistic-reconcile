import { create } from 'zustand';
import { api } from '../lib/api';
import { toast } from './toastStore';

const RUNNING = ['POI', 'AI'];

export const useProcessStore = create((set, get) => ({
  status: null,
  _poll: null,

  isRunning() {
    const s = get().status;
    return !!s && (s.running || RUNNING.includes(s.phase));
  },

  clear() {
    const id = get()._poll;
    if (id) clearInterval(id);
    set({ status: null, _poll: null });
  },

  async start(scope, folderIds) {
    try {
      const s = await api.extractStart(scope, folderIds);
      set({ status: s });
      get().poll();
      return true;
    } catch (e) {
      toast.error(e.message);
      return false;
    }
  },

  poll() {
    if (get()._poll) return;
    const id = setInterval(async () => {
      try {
        const s = await api.extractStatus();
        set({ status: s });
        if (!s.running) {
          clearInterval(id);
          set({ _poll: null });
          if (s.phase === 'DONE') toast.success(`Đã xử lý ${s.done}/${s.total} file`);
          if (s.phase === 'ERROR') toast.error('Xử lý lỗi: ' + (s.error || ''));
        }
      } catch { /* giữ nguyên, thử lại lần sau */ }
    }, 1500);
    set({ _poll: id });
  },

  // goi khi mo trang de bat lai neu dang chay
  async refresh() {
    try {
      const s = await api.extractStatus();
      set({ status: s });
      if (s?.running) get().poll();
    } catch { /* ignore */ }
  },
}));
