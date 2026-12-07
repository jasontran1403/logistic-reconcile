import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Search, GitCompareArrows, FileSpreadsheet, Inbox, AlertTriangle, RefreshCw, Loader2, Folder, Eye, Download, ChevronDown, ChevronRight, CalendarDays } from 'lucide-react';
import { api } from '../../lib/api';
import { toast } from '../../store/toastStore';
import Button from '../ui/Button';
import Modal from '../ui/Modal';
import ErrorState from '../ui/ErrorState';
import { TableSkeleton } from '../ui/Skeleton';
import FileInfoModal from '../modals/FileInfoModal';
import ReconcileModal from '../modals/ReconcileModal';
import { displayPath } from '../../lib/pathMeta';

const MISSING = 'Thiếu file tờ khai hải quan';

// Mau theo ket qua doi chieu (chi tinh 7 field header)
const REC = {
  green: { dot: 'bg-emerald-500', label: 'Khớp', text: 'Tất cả khớp' },
  amber: { dot: 'bg-amber-500', label: 'Sai ít', text: 'Sai 1-2 field' },
  red: { dot: 'bg-red-500', label: 'Sai nhiều', text: 'Sai ≥3 field' },
};
// BG ca lo khi da doi chieu xong (theo ket qua xau nhat trong lo)
const RANK = { green: 0, amber: 1, red: 2 };
const LOT_BG = {
  green: { card: 'border-emerald-500/40 bg-emerald-500/[0.07]', head: 'bg-emerald-500/15 border-emerald-500/25' },
  amber: { card: 'border-amber-500/40 bg-amber-500/[0.08]', head: 'bg-amber-500/15 border-amber-500/25' },
  red: { card: 'border-red-500/40 bg-red-500/[0.08]', head: 'bg-red-500/15 border-red-500/25' },
};

export default function DeclarationTable({ flow, reloadKey }) {
  const [q, setQ] = useState('');
  const [debounced, setDebounced] = useState('');
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [tick, setTick] = useState(0);

  const [infoFile, setInfoFile] = useState(null);
  const [reconcileFiles, setReconcileFiles] = useState(null); // mang to khai cua 1 lo (modal kiem tra)
  const [redoLot, setRedoLot] = useState(null); // {folderId, folderPath}
  const [redoing, setRedoing] = useState(false);
  const [runningId, setRunningId] = useState(null); // lo dang doi chieu (lan dau)
  const [progress, setProgress] = useState(null); // {done,total,pct} khi dang xu ly
  const [reporting, setReporting] = useState(false); // dang xuat bao cao cua user
  const [collapsed, setCollapsed] = useState(() => new Set()); // ngay dang thu gon (mac dinh mo het)
  const toggleDate = (k) => setCollapsed((s) => { const n = new Set(s); n.has(k) ? n.delete(k) : n.add(k); return n; });

  // Xuat bao cao kiem soat (PDF) CHI gom file/JOB cua chinh user dang dang nhap.
  const handleMyReport = async () => {
    setReporting(true);
    try {
      const blob = await api.myReport();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `bao-cao-cua-toi-${new Date().toISOString().slice(0, 10)}.pdf`;
      document.body.appendChild(a); a.click(); a.remove();
      URL.revokeObjectURL(url);
    } catch (e) { toast.error(e.message); } finally { setReporting(false); }
  };

  useEffect(() => {
    const t = setTimeout(() => setDebounced(q), 300);
    return () => clearTimeout(t);
  }, [q]);

  // Tai co loading (lan dau / doi flow / tim kiem / sau upload)
  useEffect(() => {
    let alive = true;
    setLoading(true); setError('');
    api.declarations(flow, debounced)
      .then((d) => { if (alive) setRows(d); })
      .catch((e) => { if (!alive) return; setError(e.message); toast.error(e.message); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [flow, debounced, reloadKey]);

  // Tai LAI SAU DOI CHIEU: cap nhat data tai cho, KHONG hien skeleton -> giu nguyen vi tri cuon.
  const firstTick = useRef(true);
  useEffect(() => {
    if (firstTick.current) { firstTick.current = false; return; }
    let alive = true;
    api.declarations(flow, debounced)
      .then((d) => { if (alive) setRows(d); })
      .catch(() => {});
    return () => { alive = false; };
  }, [tick]); // eslint-disable-line react-hooks/exhaustive-deps

  // Gom theo lo: 1 lo co the co nhieu to khai
  const groups = useMemo(() => {
    const m = new Map();
    for (const r of rows) {
      if (!m.has(r.folderId))
        m.set(r.folderId, { folderId: r.folderId, folderPath: r.folderPath, owned: r.owned, items: [] });
      m.get(r.folderId).items.push(r);
    }
    return [...m.values()];
  }, [rows]);

  const missingCount = useMemo(() => rows.filter((r) => !r.declaration).length, [rows]);
  const folderOf = (rel) => displayPath(rel).split('/').slice(1).join(' / ') || '-';
  // Tên lô (bỏ 2 cấp ngày/tháng ở đầu) để hiển thị trong thẻ JOB khi đã có header ngày.
  const lotLabel = (g) => { const p = folderOf(g.folderPath).split(' / '); return p.slice(2).join(' / ') || p.join(' / '); };

  // Gom các lô THEO NGÀY (path dạng "MM.YYYY / DD.MM / LG..."); mới nhất -> cũ nhất.
  const dateGroups = useMemo(() => {
    const info = (g) => {
      const p = folderOf(g.folderPath).split(' / ');
      const my = (p[0] || '').split('.');  // [MM, YYYY]
      const dm = (p[1] || '').split('.');  // [DD, MM]
      const dd = dm[0], mm = my[0] || dm[1], yy = my[1];
      return (dd && mm && yy)
        ? { key: `${yy}-${mm}-${dd}`, label: `${dd}/${mm}/${yy}`, sort: (+yy) * 10000 + (+mm) * 100 + (+dd) }
        : { key: p[0] || 'khac', label: p[0] || 'Khác', sort: 0 };
    };
    const m = new Map();
    for (const g of groups) {
      const d = info(g);
      if (!m.has(d.key)) m.set(d.key, { ...d, groups: [] });
      m.get(d.key).groups.push(g);
    }
    return [...m.values()].sort((a, b) => b.sort - a.sort);
  }, [groups]); // eslint-disable-line react-hooks/exhaustive-deps

  const doRedo = async () => {
    if (!redoLot) return;
    setRedoing(true);
    try {
      await api.reconcileRedo(redoLot.folderId);
      toast.success('Đã đối chiếu lại lô');
      setRedoLot(null);
      setTick((t) => t + 1);
    } catch (e) { toast.error(e.message); } finally { setRedoing(false); }
  };

  // Doi chieu CA LO (1 nut cho tat ca to khai trong lo) + poll tien trinh %
  const runLot = async (g) => {
    setRunningId(g.folderId);
    setProgress({ done: 0, total: 0, pct: 0 });
    let timer = setInterval(async () => {
      try {
        const p = await api.reconcileProgress(g.folderId);
        if (!p || !p.running) return;
        const pct = p.total > 0 ? Math.min(99, Math.round((p.done / p.total) * 100)) : 0;
        setProgress({ done: p.done, total: p.total, pct });
      } catch { /* bo qua */ }
    }, 700);
    try {
      await api.reconcileRun(g.folderId);
      toast.success('Đã đối chiếu lô');
      setTick((t) => t + 1);
    } catch (e) { toast.error(e.message); }
    finally { clearInterval(timer); setRunningId(null); setProgress(null); }
  };

  return (
    <div className="h-full flex flex-col rounded-2xl bg-surface border border-border overflow-hidden">
      <div className="shrink-0 flex flex-col sm:flex-row sm:items-center gap-3 p-4 border-b border-border">
        <div className="flex-1">
          <h2 className="font-semibold text-text flex items-center gap-2">
            <FileSpreadsheet size={18} className="text-primary" />
            Tờ khai {flow === 'IMPORT' ? 'nhập khẩu' : 'xuất khẩu'}
          </h2>
          <p className="text-sm text-text-2">
            {error ? '—' : <>{groups.length} lô{missingCount > 0 && <span className="text-red-500"> · thiếu {missingCount} tờ khai</span>}</>}
          </p>
          <div className="flex items-center gap-3 mt-1 text-[11px] text-text-2">
            {Object.entries(REC).map(([k, v]) => (
              <span key={k} className="flex items-center gap-1">
                <span className={`inline-block w-2 h-2 rounded-full ${v.dot}`} /> {v.label}
              </span>
            ))}
          </div>
        </div>
        <div className="relative sm:w-72">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-2" />
          <input
            value={q} onChange={(e) => setQ(e.target.value)} disabled={!!error && !loading}
            placeholder="Tìm theo tên file / lô…"
            className="w-full pl-9 pr-3 py-2 rounded-xl bg-surface-2/50 border border-border text-sm
              focus:outline-none focus:ring-2 focus:ring-ring/40 disabled:opacity-50"
          />
        </div>
        <Button variant="outline" size="sm" onClick={handleMyReport} disabled={reporting}
          title="Xuất báo cáo kiểm soát (chỉ file/lô của bạn)" className="whitespace-nowrap shrink-0">
          {reporting ? <Loader2 size={15} className="animate-spin" /> : <Download size={15} />} Xuất báo cáo
        </Button>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-2">
        {loading ? (
          <TableSkeleton rows={8} />
        ) : error ? (
          <ErrorState message={error} onRetry={() => setTick((t) => t + 1)} />
        ) : groups.length === 0 ? (
          <div className="p-12 flex flex-col items-center text-text-2">
            <Inbox size={34} className="mb-2 opacity-60" />
            <p>Chưa có lô nào. Hãy upload hồ sơ để đối chiếu.</p>
          </div>
        ) : (
          <AnimatePresence initial={false}>
            {dateGroups.map((dg) => {
              const open = !collapsed.has(dg.key);
              return (
                <div key={dg.key} className="rounded-xl border border-border/60 bg-surface-2/10 overflow-hidden">
                  {/* Header NGÀY - bấm để thu gọn/mở */}
                  <button type="button" onClick={() => toggleDate(dg.key)}
                    className="w-full flex items-center gap-2 px-3 py-2.5 bg-surface-2/40 hover:bg-surface-2/60 transition-colors">
                    {open ? <ChevronDown size={16} className="text-text-2 shrink-0" /> : <ChevronRight size={16} className="text-text-2 shrink-0" />}
                    <CalendarDays size={15} className="text-primary shrink-0" />
                    <span className="font-semibold text-text">{dg.label}</span>
                    <span className="text-xs text-text-2">· {dg.groups.length} lô</span>
                  </button>
                  {open && (
                    <div className="p-2 space-y-2">
                      {dg.groups.map((g) => {
              const hasDecl = g.items.some((it) => it.declaration);
              // Lo "da doi chieu" khi co it nhat 1 to khai co ket qua (recColor != null)
              const reconciled = g.items.some((it) => it.declaration && it.recColor);
              const running = runningId === g.folderId;
              // Mau ca lo = ket qua xau nhat trong cac to khai da doi chieu
              const lotKey = g.items.reduce((w, it) => {
                if (!it.recColor) return w;
                return (w == null || RANK[it.recColor] > RANK[w]) ? it.recColor : w;
              }, null);
              const lotC = lotKey ? LOT_BG[lotKey] : null;
              return (
                <motion.div key={g.folderId}
                  initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
                  className={`rounded-xl border overflow-hidden ${lotC ? lotC.card : 'border-border bg-surface-2/20'}`}>
                  {/* Header lo: 1 nut doi chieu + 1 nut kiem tra cho CA LO (tat ca to khai) */}
                  <div className={`flex items-center gap-2 px-3 py-2 border-b ${lotC ? lotC.head : 'bg-surface-2/40 border-border/60'}`}>
                    <Folder size={15} className="text-primary shrink-0" />
                    <span className="text-sm font-medium text-text truncate flex-1">{lotLabel(g)}</span>
                    {running && (
                      <span className="flex items-center gap-2 shrink-0 text-xs text-text-2">
                        <span className="h-1.5 w-28 overflow-hidden rounded-full bg-surface-2">
                          <span className="block h-full rounded-full bg-primary transition-all duration-300"
                            style={{ width: `${progress?.pct ?? 0}%` }} />
                        </span>
                        <span className="tabular-nums">Đang xử lý… {progress?.pct ?? 0}%</span>
                      </span>
                    )}
                    {g.owned && hasDecl && !reconciled && !running && (
                      <Button variant="accent" size="sm" className="whitespace-nowrap shrink-0"
                        title="Đối chiếu tất cả tờ khai trong lô"
                        onClick={() => runLot(g)}>
                        <GitCompareArrows size={14} /> Đối chiếu
                      </Button>
                    )}
                    {g.owned && hasDecl && reconciled && !running && (
                      <>
                        <Button variant="outline" size="sm" className="whitespace-nowrap shrink-0"
                          title="Xem lại kết quả đã đối chiếu (không chạy lại)"
                          onClick={() => setReconcileFiles(g.items.filter((it) => it.declaration).map((it) => it.declaration))}>
                          <Eye size={15} /> Kiểm tra
                        </Button>
                        <Button variant="outline" size="sm" className="whitespace-nowrap shrink-0"
                          title="Xóa kết quả & đối chiếu lại tất cả tờ khai trong lô"
                          onClick={() => setRedoLot(g)}>
                          <RefreshCw size={14} /> Đối chiếu lại
                        </Button>
                      </>
                    )}
                  </div>
                  {/* Cac to khai trong lo: moi dong = 1 to khai (chi hien mau + ten) */}
                  <div className="divide-y divide-border/50">
                    {g.items.map((r, idx) => {
                      if (!r.declaration) {
                        return (
                          <div key={`m${idx}`} className="flex items-center gap-2 px-3 py-2.5 text-red-500 italic text-sm">
                            <AlertTriangle size={14} /> {MISSING}
                          </div>
                        );
                      }
                      const rec = REC[r.recColor];
                      return (
                        <div key={r.declaration.id} className={`flex items-center gap-2 px-3 py-2.5 transition-colors ${lotC ? 'hover:bg-white/5' : 'hover:bg-surface-2/40'}`}>
                          {rec
                            ? <span className={`inline-block w-2.5 h-2.5 rounded-full shrink-0 ${rec.dot}`} title={rec.text} />
                            : <span className="inline-block w-2.5 h-2.5 rounded-full shrink-0 bg-border" title="Chưa đối chiếu" />}
                          <button onClick={() => setInfoFile(r.declaration)}
                            className="text-text text-sm font-medium hover:text-primary hover:underline text-left truncate flex-1">
                            {r.declaration.fileName}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </motion.div>
              );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </AnimatePresence>
        )}
      </div>

      <FileInfoModal file={infoFile} flow={flow} onClose={() => setInfoFile(null)} />
      <ReconcileModal files={reconcileFiles} onClose={() => { setReconcileFiles(null); setTick((t) => t + 1); }} />

      <Modal open={!!redoLot} onClose={() => !redoing && setRedoLot(null)} size="md"
        title="Đối chiếu lại lô?" icon={<RefreshCw size={18} />}>
        <div className="p-5">
          <p className="text-sm text-text-2">
            Xóa kết quả đã lưu và xử lý lại <b className="text-text">tất cả tờ khai</b> trong lô{' '}
            <b className="text-text">{redoLot ? folderOf(redoLot.folderPath) : ''}</b>. Hệ thống sẽ trích xuất lại
            (gọi AI, tốn token) rồi đối chiếu, có thể mất ~10–20 giây.
          </p>
          <div className="flex justify-end gap-2 mt-5">
            <Button variant="outline" size="sm" onClick={() => setRedoLot(null)} disabled={redoing}>Hủy</Button>
            <Button variant="accent" size="sm" onClick={doRedo} disabled={redoing}>
              {redoing ? <Loader2 size={15} className="animate-spin" /> : <RefreshCw size={15} />} Đối chiếu lại
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
