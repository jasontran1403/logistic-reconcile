import { create } from 'zustand';
import { api, uploadChunk } from '../lib/api';
import { toast } from './toastStore';

const CHUNK_SIZE = 2 * 1024 * 1024; // 2MB / chunk

function destToFields(dest, rootId) {
  if (dest.folderId != null) return { targetFolderId: dest.folderId };
  if (dest.flowRoot) return { targetFolderId: rootId };
  return { month: dest.month, day: dest.day, lot: dest.lot };
}

export const useUploadStore = create((set, get) => ({
  active: false,       // co phien dang chay / vua xong chua dismiss
  minimized: false,    // modal da thu nho thanh icon
  phase: 'idle',       // idle|preparing|uploading|committing|done|error|aborted
  flow: null,
  batchId: null,
  files: [],           // {clientId,name,size,sent,percent,status,docType,error}
  totalBytes: 0,
  sentBytes: 0,
  doneCount: 0,
  totalCount: 0,
  overallPercent: 0,
  currentFileName: '',
  currentPercent: 0,
  speedBps: 0,
  errorMsg: '',
  _controller: null,
  _lastTick: 0,

  setMinimized: (v) => set({ minimized: v }),

  reset: () =>
    set({
      active: false, minimized: false, phase: 'idle', flow: null, batchId: null,
      files: [], totalBytes: 0, sentBytes: 0, doneCount: 0, totalCount: 0,
      overallPercent: 0, currentFileName: '', currentPercent: 0, speedBps: 0,
      errorMsg: '', _controller: null, _lastTick: 0,
    }),

  dismiss() {
    const { phase } = get();
    if (phase === 'uploading' || phase === 'preparing' || phase === 'committing') return;
    get().reset();
  },

  abort() {
    const c = get()._controller;
    if (c) c.abort();
  },

  // Cap nhat so byte da gui cua 1 file -> tinh lai % tong + % file hien tai
  _progress(clientId, sent) {
    const files = get().files.map((f) =>
      f.clientId === clientId
        ? { ...f, sent, percent: f.size ? Math.min(100, (sent / f.size) * 100) : 100 }
        : f
    );
    const sentBytes = files.reduce((a, f) => a + f.sent, 0);
    const totalBytes = get().totalBytes || 1;
    const cur = files.find((f) => f.clientId === clientId);
    set({
      files,
      sentBytes,
      overallPercent: Math.min(100, (sentBytes / totalBytes) * 100),
      currentFileName: cur?.name || get().currentFileName,
      currentPercent: cur?.percent || 0,
    });
  },

  _tickSpeed(chunkBytes) {
    const now = performance.now();
    const last = get()._lastTick || now;
    const dt = (now - last) / 1000;
    if (dt > 0) {
      const inst = chunkBytes / dt;
      const prev = get().speedBps;
      const ema = prev ? prev * 0.7 + inst * 0.3 : inst; // lam muot
      set({ speedBps: ema, _lastTick: now });
    } else {
      set({ _lastTick: now });
    }
  },

  async start(flow, planItems) {
    if (get().active && ['preparing', 'uploading', 'committing'].includes(get().phase)) {
      throw new Error('Đang có một phiên upload chạy. Vui lòng đợi hoặc hủy trước.');
    }
    const controller = new AbortController();
    const signal = controller.signal;
    const totalBytes = planItems.reduce((a, p) => a + p.size, 0);

    set({
      active: true, minimized: false, phase: 'preparing', flow,
      files: planItems.map((p) => ({
        clientId: p.clientId, name: p.fileName, size: p.size,
        sent: 0, percent: 0, status: 'pending', docType: p.docType, error: '',
      })),
      totalBytes, sentBytes: 0, doneCount: 0, totalCount: planItems.length,
      overallPercent: 0, currentFileName: '', currentPercent: 0, speedBps: 0,
      errorMsg: '', batchId: null, _controller: controller, _lastTick: performance.now(),
    });

    let batchId = null;
    try {
      // Can id cua flow root neu co file master data o goc
      let rootId = null;
      if (planItems.some((p) => p.dest.flowRoot)) {
        rootId = (await api.folderRoot(flow)).id;
      }

      // 1) INIT
      const initFiles = planItems.map((p) => ({
        clientId: p.clientId,
        fileName: p.fileName,
        size: p.size,
        ...destToFields(p.dest, rootId),
      }));
      const resp = await api.uploadInit(flow, initFiles);
      batchId = resp.batchId;
      set({ batchId, phase: 'uploading' });

      const uploadIdByClient = {};
      resp.files.forEach((f) => { uploadIdByClient[f.clientId] = f.uploadId; });

      // 2) Gui tung file (tuan tu), moi file chia chunk
      for (const p of planItems) {
        if (signal.aborted) throw new DOMException('Aborted', 'AbortError');
        const uploadId = uploadIdByClient[p.clientId];
        get()._setStatus(p.clientId, 'uploading');

        const size = p.size;
        const chunks = Math.max(1, Math.ceil(size / CHUNK_SIZE));
        for (let ci = 0; ci < chunks; ci++) {
          if (signal.aborted) throw new DOMException('Aborted', 'AbortError');
          const start = ci * CHUNK_SIZE;
          const end = Math.min(size, start + CHUNK_SIZE);
          const blob = p.file.slice(start, end);
          await uploadChunk({
            batchId, uploadId, chunkIndex: ci, blob, signal,
            onProgress: (loaded) => get()._progress(p.clientId, start + loaded),
          });
          get()._progress(p.clientId, end);
          get()._tickSpeed(blob.size);
        }
        await api.uploadComplete(batchId, uploadId);
        get()._setStatus(p.clientId, 'done');
        set({ doneCount: get().doneCount + 1 });
      }

      // 3) COMMIT (all-or-nothing)
      set({ phase: 'committing' });
      await api.uploadCommit(batchId);
      set({ phase: 'done', overallPercent: 100, speedBps: 0 });
      toast.success(`Đã lưu ${get().doneCount} file vào server`);
    } catch (e) {
      const aborted = e?.name === 'AbortError';
      // Yeu cau server rollback - khong luu gi
      if (batchId) {
        try { await api.uploadAbort(batchId); } catch { /* ignore */ }
      }
      const msg = aborted ? 'Đã hủy. Server không lưu lại file nào.' : (e.message || 'Lỗi upload');
      set({ phase: aborted ? 'aborted' : 'error', errorMsg: msg, speedBps: 0 });
      if (aborted) toast.info(msg);
      else toast.error('Upload thất bại: ' + msg);
    }
  },

  _setStatus(clientId, status) {
    set({
      files: get().files.map((f) =>
        f.clientId === clientId ? { ...f, status } : f
      ),
    });
  },
}));
