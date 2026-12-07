import { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Database, FolderCog, Search, Loader2, Boxes, Cpu, CheckCircle2, AlertTriangle, ChevronRight, ChevronDown, CalendarDays } from 'lucide-react';
import Modal from '../ui/Modal';
import Button from '../ui/Button';
import ProgressBar from '../ui/ProgressBar';
import { api } from '../../lib/api';
import { toast } from '../../store/toastStore';
import { useProcessStore } from '../../store/processStore';
import { clampPercent } from '../../lib/format';

function flattenLots(nodes, acc = []) {
  for (const n of nodes || []) {
    if (n.level === 'LOT') acc.push(n);
    if (n.children) flattenLots(n.children, acc);
  }
  return acc;
}

// Gom lo theo NGAY (Thang MM.yyyy -> Ngay dd.MM) -> header ngay/thang/nam + list job ben trong.
function buildDateGroups(months) {
  const groups = [];
  for (const m of months || []) {              // MONTH: MM.yyyy
    const [MM, yyyy] = String(m.name || '').split('.');
    for (const d of m.children || []) {         // DAY: dd.MM
      const lots = flattenLots(d.children || []);
      if (!lots.length) continue;
      const dd = String(d.name || '').split('.')[0] || '';
      groups.push({
        key: `${m.name}/${d.name}`,
        label: `${dd}/${MM || '??'}/${yyyy || '????'}`,
        sort: `${yyyy || ''}${MM || ''}${dd}`,
        lots,
      });
    }
    // Lo nam truc tiep trong thang (neu co) -> gom theo thang
    const direct = (m.children || []).filter((n) => n.level === 'LOT');
    if (direct.length) groups.push({ key: `${m.name}`, label: `${MM}/${yyyy}`, sort: `${yyyy || ''}${MM || ''}99`, lots: direct });
  }
  groups.sort((a, b) => b.sort.localeCompare(a.sort)); // moi nhat truoc
  return groups;
}

const PHASE_LABEL = {
  POI: 'Đang đọc xlsx / docx…',
  AI: 'Đang xử lý PDF bằng AI (Batch)…',
  DONE: 'Hoàn tất ✓',
  ERROR: 'Lỗi',
  IDLE: '',
};

export default function ProcessModal({ open, onClose, flow }) {
  const [mode, setMode] = useState('all');
  const [tree, setTree] = useState([]);           // cac node Thang (MM.yyyy)
  const [loadingLots, setLoadingLots] = useState(false);
  const [checked, setChecked] = useState(() => new Set());
  const [q, setQ] = useState('');
  const [expanded, setExpanded] = useState(() => new Set()); // key ngay dang mo
  const [reimporting, setReimporting] = useState(false);     // dang nap lai master data

  const status = useProcessStore((s) => s.status);
  const start = useProcessStore((s) => s.start);
  const clear = useProcessStore((s) => s.clear);
  const running = useProcessStore((s) => s.isRunning());

  const done = !running && (status?.phase === 'DONE' || status?.phase === 'ERROR');

  // Dong modal: neu da xong thi xoa trang thai de lan sau mo lai ve man chon lo
  const handleClose = () => {
    if (done) clear();
    onClose();
  };

  // Quay lai man chon lo de xu ly lo khac
  const handleReset = () => {
    clear();
    setChecked(new Set());
    setQ('');
  };

  // Nap lai master data: xoa data cu + doc lai 2 file o cap flow (Material: ca sheet; Tooling: sheet Verified)
  const handleReimportMaster = async () => {
    setReimporting(true);
    try {
      const r = await api.masterReimport();
      toast.success(r?.detail || `Đã nạp lại master data: ${r?.count ?? 0} dòng`);
    } catch (e) {
      toast.error(e.message || 'Nạp lại master data lỗi');
    } finally {
      setReimporting(false);
    }
  };

  useEffect(() => {
    if (open && mode === 'selected' && tree.length === 0) {
      setLoadingLots(true);
      // Lay ca 2 luong de chon (gom theo ngay, moi nhat truoc)
      Promise.all([api.tree('IMPORT'), api.tree('EXPORT')])
        .then(([imp, exp]) => {
          const merged = [...(imp || []), ...(exp || [])];
          setTree(merged);
          // Mo san nhom moi nhat cho de thao tac
          const g = buildDateGroups(merged);
          if (g[0]) setExpanded(new Set([g[0].key]));
        })
        .catch((e) => toast.error(e.message))
        .finally(() => setLoadingLots(false));
    }
  }, [open, mode, tree.length]); // eslint-disable-line react-hooks/exhaustive-deps

  const groups = useMemo(() => buildDateGroups(tree), [tree]);
  const filteredGroups = useMemo(() => {
    const ql = q.trim().toLowerCase();
    if (!ql) return groups;
    return groups
      .map((g) => ({ ...g, lots: g.lots.filter((l) => l.name.toLowerCase().includes(ql)) }))
      .filter((g) => g.lots.length);
  }, [groups, q]);
  const filteredLots = useMemo(() => filteredGroups.flatMap((g) => g.lots), [filteredGroups]);

  const toggleGroup = (key) => setExpanded((prev) => {
    const n = new Set(prev); n.has(key) ? n.delete(key) : n.add(key); return n;
  });
  const setGroupChecked = (g, on) => setChecked((prev) => {
    const n = new Set(prev);
    g.lots.forEach((l) => (on ? n.add(l.id) : n.delete(l.id)));
    return n;
  });

  const toggle = (id) => setChecked((prev) => {
    const n = new Set(prev);
    n.has(id) ? n.delete(id) : n.add(id);
    return n;
  });

  const handleStart = async () => {
    if (mode === 'selected' && checked.size === 0) { toast.error('Hãy chọn ít nhất 1 folder lô.'); return; }
    await start(mode === 'all' ? 'ALL' : 'SELECTED', mode === 'all' ? [] : [...checked]);
  };

  const pct = status?.total ? (status.done / status.total) * 100 : 0;

  return (
    <Modal open={open} onClose={handleClose}
      title="Xử lý thành data để đối chiếu" subtitle="Trích xuất dữ liệu từ các file trong folder lô"
      icon={<Database size={18} />} size="xl"
      footer={running ? (
        <div className="flex items-center justify-between">
          <span className="text-sm text-text-2">Đang chạy nền — có thể đóng, tiến trình vẫn tiếp tục.</span>
          <Button variant="ghost" size="sm" onClick={handleClose}>Đóng</Button>
        </div>
      ) : done ? (
        <div className="flex items-center justify-end gap-2">
          <Button variant="ghost" size="sm" onClick={handleReset}>Xử lý lô khác</Button>
          <Button variant="accent" size="md" onClick={handleClose}>
            <CheckCircle2 size={16} /> Xong
          </Button>
        </div>
      ) : (
        <div className="flex items-center justify-end gap-2">
          <Button variant="ghost" size="sm" onClick={handleClose}>Đóng</Button>
          <Button variant="accent" size="md" onClick={handleStart}>
            <Cpu size={16} /> Bắt đầu xử lý
          </Button>
        </div>
      )}
    >
      {running || status?.phase === 'DONE' || status?.phase === 'ERROR' ? (
        <div className="space-y-4">
          <div className="rounded-2xl bg-surface-2/40 border border-border p-4">
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm font-medium text-text flex items-center gap-2">
                {status.phase === 'DONE' ? <CheckCircle2 size={16} className="text-green-500" />
                  : status.phase === 'ERROR' ? <AlertTriangle size={16} className="text-red-500" />
                  : <Loader2 size={16} className="animate-spin text-accent" />}
                {PHASE_LABEL[status.phase] || ''}
              </span>
              <span className="text-sm font-semibold text-text">{status.done}/{status.total}</span>
            </div>
            <ProgressBar value={pct} color="accent" />
            <div className="flex items-center justify-between mt-2 text-xs text-text-2">
              <span>{clampPercent(pct)}%{status.pdfTotal > 0 && ` · ${status.pdfTotal} file qua AI`}</span>
              {status.phase !== 'DONE' && status.currentFile && (
                <span className="truncate max-w-[55%]">Đang xử lý: {status.currentFile}</span>
              )}
            </div>
          </div>
          {status.phase === 'ERROR' && status.error && (
            <div className="rounded-xl border border-red-400/40 bg-red-500/10 p-3 text-sm text-red-500">{status.error}</div>
          )}
          {status.phase === 'AI' && (
            <p className="text-xs text-text-2">File nguồn chạy qua Batch API (Haiku) nên có thể mất vài phút — cứ đóng modal, tiến trình vẫn chạy nền.</p>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {/* 2 lua chon */}
          <div className="grid sm:grid-cols-2 gap-3">
            <button onClick={() => setMode('all')}
              className={`text-left p-4 rounded-2xl border transition-colors ${mode === 'all' ? 'border-accent bg-accent/5' : 'border-border hover:bg-surface-2'}`}>
              <div className="flex items-center gap-2 font-medium text-text"><Database size={18} className="text-primary" /> Xử lý tất cả</div>
              <p className="text-sm text-text-2 mt-1">Quét & xử lý toàn bộ folder lô (Nhập + Xuất). File đã xử lý sẽ bỏ qua.</p>
            </button>
            <button onClick={() => setMode('selected')}
              className={`text-left p-4 rounded-2xl border transition-colors ${mode === 'selected' ? 'border-accent bg-accent/5' : 'border-border hover:bg-surface-2'}`}>
              <div className="flex items-center gap-2 font-medium text-text"><FolderCog size={18} className="text-primary" /> Chọn folder lô</div>
              <p className="text-sm text-text-2 mt-1">Chọn nhiều folder lô để đưa vào hàng đợi xử lý.</p>
            </button>
          </div>

          {/* Master data: nap lai tu 2 file o cap Nhap-khau (xoa cu, doc lai theo sheet da khai bao) */}
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-border bg-surface-2/30 p-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2 font-medium text-text"><Boxes size={16} className="text-primary" /> Master data (HS / mô tả theo Part)</div>
              <p className="text-sm text-text-2 mt-0.5">Nạp lại từ 2 file ở cấp Nhập-khẩu (Material: cả sheet; Tooling: sheet “Verified”). Nạp lại sẽ xóa dữ liệu cũ.</p>
            </div>
            <Button variant="ghost" size="sm" onClick={handleReimportMaster} disabled={reimporting}>
              {reimporting ? <Loader2 size={15} className="animate-spin" /> : <Database size={15} />} Nạp lại
            </Button>
          </div>

          {mode === 'selected' && (
            <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }}
              className="rounded-xl border border-border bg-surface-2/30 p-3">
              <div className="relative mb-2">
                <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-2" />
                <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm folder lô…"
                  className="w-full pl-9 pr-3 py-2 rounded-lg bg-surface border border-border text-sm focus:outline-none focus:ring-2 focus:ring-ring/40" />
              </div>
              <div className="flex items-center justify-between text-xs text-text-2 mb-1">
                <span>Đã chọn {checked.size}</span>
                <button className="hover:underline" onClick={() => setChecked(new Set(filteredLots.map((l) => l.id)))}>Chọn tất cả (đang lọc)</button>
              </div>
              <div className="max-h-[48vh] overflow-y-auto rounded-lg divide-y divide-border/50">
                {loadingLots ? (
                  <div className="flex items-center gap-2 text-text-2 text-sm p-3"><Loader2 size={15} className="animate-spin" /> Đang tải…</div>
                ) : filteredGroups.length === 0 ? (
                  <p className="text-sm text-text-2 p-3">Không có folder lô.</p>
                ) : filteredGroups.map((g) => {
                  const isOpen = !!q.trim() || expanded.has(g.key);
                  const selCount = g.lots.filter((l) => checked.has(l.id)).length;
                  const all = selCount === g.lots.length && g.lots.length > 0;
                  return (
                    <div key={g.key}>
                      {/* Header ngay/thang/nam - collapse/expand */}
                      <div className="flex items-center gap-2 px-2 py-2 bg-surface-2/40 sticky top-0">
                        <button onClick={() => toggleGroup(g.key)} className="text-text-2 hover:text-text">
                          {isOpen ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                        </button>
                        <input type="checkbox" checked={all}
                          ref={(el) => { if (el) el.indeterminate = selCount > 0 && !all; }}
                          onChange={(e) => setGroupChecked(g, e.target.checked)} className="accent-[#FFC801]" />
                        <button onClick={() => toggleGroup(g.key)}
                          className="flex items-center gap-1.5 text-sm font-medium text-text flex-1 text-left">
                          <CalendarDays size={14} className="text-primary" /> {g.label}
                          <span className="text-xs text-text-2 font-normal">· {g.lots.length} lô{selCount > 0 ? ` · chọn ${selCount}` : ''}</span>
                        </button>
                      </div>
                      {/* List job trong ngay */}
                      {isOpen && g.lots.map((l) => (
                        <label key={l.id} className="flex items-center gap-2 pl-9 pr-2 py-1.5 hover:bg-surface-2 cursor-pointer">
                          <input type="checkbox" checked={checked.has(l.id)} onChange={() => toggle(l.id)} className="accent-[#FFC801]" />
                          <Boxes size={14} className="text-primary shrink-0" />
                          <span className="text-sm text-text truncate">{l.name}</span>
                        </label>
                      ))}
                    </div>
                  );
                })}
              </div>
            </motion.div>
          )}
        </div>
      )}
    </Modal>
  );
}
