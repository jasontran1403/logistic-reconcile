import { useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { GitCompareArrows, FileStack, Sparkles } from 'lucide-react';
import BigModal from '../ui/BigModal';
import FilePreview from '../preview/FilePreview';
import ErrorState from '../ui/ErrorState';
import { ContentSkeleton } from '../ui/Skeleton';
import { api } from '../../lib/api';
import { toast } from '../../store/toastStore';
import { DOC_LABELS } from '../../lib/classify';
import { buildHighlights } from '../../lib/fields';
import { countryCode } from '../../lib/countries';

// Parse so theo VN (1.234,56) hoac quoc te (1,234.56) -> number. 107,1 = 107.1000 = 107.1
function parseNum(s) {
  if (s == null) return null;
  let t = String(s).replace(/[^0-9.,-]/g, '').trim();
  const neg = t.startsWith('-'); t = t.replace(/-/g, '');
  if (!t) return null;
  const dots = (t.match(/\./g) || []).length, commas = (t.match(/,/g) || []).length;
  const ld = t.lastIndexOf('.'), lc = t.lastIndexOf(',');
  if (dots && commas) t = lc > ld ? t.replace(/\./g, '').replace(',', '.') : t.replace(/,/g, '');
  else if (commas) t = commas > 1 ? t.replace(/,/g, '') : t.replace(',', '.');
  else if (dots) { if (dots > 1) t = t.replace(/\./g, ''); else if (t.substring(ld + 1).length === 3) t = t.replace(/\./g, ''); }
  const n = parseFloat(t);
  return isNaN(n) ? null : (neg ? -n : n);
}

// Overlay animation khi AI dang doi chieu
function AiProcessing() {
  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      className="absolute inset-0 z-30 grid place-items-center bg-surface/85 backdrop-blur-sm">
      <div className="text-center">
        <div className="relative mx-auto mb-4 w-16 h-16">
          <motion.div className="absolute inset-0 rounded-2xl bg-primary/20"
            animate={{ scale: [1, 1.25, 1], opacity: [0.6, 0, 0.6] }}
            transition={{ duration: 1.6, repeat: Infinity, ease: 'easeInOut' }} />
          <motion.div className="absolute inset-0 grid place-items-center rounded-2xl bg-primary text-on-primary"
            animate={{ rotate: [0, 8, -8, 0] }}
            transition={{ duration: 2, repeat: Infinity, ease: 'easeInOut' }}>
            <Sparkles size={28} />
          </motion.div>
        </div>
        <p className="text-sm font-medium text-text">Đang đối chiếu bằng AI…</p>
        <p className="text-xs text-text-2 mt-1">Trích xuất &amp; so khớp dữ liệu trong lô</p>
        <div className="mt-3 mx-auto h-1 w-40 overflow-hidden rounded-full bg-surface-2">
          <motion.div className="h-full w-1/3 bg-primary rounded-full"
            animate={{ x: ['-120%', '360%'] }}
            transition={{ duration: 1.1, repeat: Infinity, ease: 'easeInOut' }} />
        </div>
      </div>
    </motion.div>
  );
}

/**
 * Doi chieu: trai = preview to khai, phai = container bang chung (cac file cung lo).
 */
// File bang chung ko dung: packing list (ko phai invoice/awb header)
const PL_RE = /_PL[_.]|packing/i;
// Bang chung chi hien PDF/Word (docx -> PDF). Khong hien file bang tinh (xlsx/xls/xlsb/csv).
const SHEET_RE = /\.(xlsx|xls|xlsm|xlsb|csv)$/i;

export default function ReconcileModal({ files, onClose }) {
  const decls = files && files.length ? files : null;        // mang to khai cung 1 lo
  const folderId = decls ? decls[0].folderId : null;
  const [declIdx, setDeclIdx] = useState(0);                 // to khai dang xem (next/prev ben trai)
  const cur = decls ? decls[Math.min(declIdx, decls.length - 1)] : null;

  const [rawEvidence, setRawEvidence] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [sel, setSel] = useState(0);
  const [allResults, setAllResults] = useState([]);          // ket qua doi chieu ca lo
  const [rightHL, setRightHL] = useState([]); // highlight nguoc tren bang chung khi hover
  const [hoverFile, setHoverFile] = useState(null); // ten file nguon dang hover (de doi mau tab)
  const [srcFields, setSrcFields] = useState([]); // toa do field nguon (bbox) de highlight PDF scan
  const [aiLoading, setAiLoading] = useState(false);

  // Doi lo -> ve to khai dau tien
  useEffect(() => { setDeclIdx(0); }, [folderId]);

  // Highlight tren to khai = ket qua cua RIENG to khai dang xem (tinh lai ngay khi next/prev, khong reload)
  // Highlight tờ khai: preview bằng PDF (LibreOffice) -> dò chữ theo giá trị (tight + neo nhãn).
  const highlights = useMemo(() => {
    if (!cur) return [];
    const mine = allResults.filter((x) => !x.declFile || x.declFile === cur.relativePath);
    return buildHighlights(mine);
  }, [allResults, cur]);

  // Bang chung hien thi = bo master/to khai/junk (BE) + bo packing list (ten)
  // + bo file trich xuat KHONG ra field nao (file trang / scan loi) khi da co data trich xuat.
  const evidence = useMemo(() => {
    const curRel = cur ? cur.relativePath : null;
    let base = rawEvidence.filter((f) => f.relativePath !== curRel && !PL_RE.test(f.fileName) && !SHEET_RE.test(f.fileName));
    // Lô có hóa đơn SCI (<số hóa đơn>_SCI.pdf) -> ẩn bản invoice scan (vd ...INV.SWA.HIZ...pdf)
    const hasSci = base.some((f) => f.docType === 'INVOICE' && /_sci/i.test(f.fileName));
    if (hasSci) base = base.filter((f) => !(f.docType === 'INVOICE' && !/_sci/i.test(f.fileName)));
    if (!srcFields.length) return base; // chua co data trich xuat -> hien tat ca (tru PL)
    const useful = new Set(srcFields.map((s) => s.fileName));
    return base.filter((f) => useful.has(f.fileName));
  }, [rawEvidence, srcFields, cur]);

  // Nap bang chung + ket qua THEO LO (chi chay lai khi doi lo, khong chay lai khi next/prev to khai)
  useEffect(() => {
    if (folderId == null) { setRawEvidence([]); setError(''); setAllResults([]); setSrcFields([]); setAiLoading(false); return; }
    setLoading(true); setError(''); setSel(0); setAllResults([]); setSrcFields([]); setRightHL([]); setHoverFile(null);
    api.reconcileSourceFields(folderId).then(setSrcFields).catch(() => {});
    api.folderContent(folderId)
      .then((c) => setRawEvidence((c.files || []).filter((f) =>
        f.docType !== 'MASTER_DATA'      // bo master data
        && f.docType !== 'DECLARATION'   // bo cac to khai (ko phai bang chung)
        && f.docType !== 'JUNK')))        // bo file rac / scan trang
      .catch((e) => { setError(e.message); toast.error(e.message); })
      .finally(() => setLoading(false));

    // Dam bao co ket qua: chua co -> goi AI ngay (animation chay den khi xong);
    // da co -> animation toi thieu 1200ms cho chuyen nghiep.
    setAiLoading(true);
    const start = Date.now();
    api.reconcileEnsure(folderId)
      .then((r) => {
        const apply = () => { setAllResults(r.results || []); setAiLoading(false); };
        if (r.computed) apply();
        else setTimeout(apply, Math.max(0, 1200 - (Date.now() - start)));
        // Vua trich xuat xong -> nap lai toa do field nguon de loc file trang/scan loi
        if (r.computed) api.reconcileSourceFields(folderId).then(setSrcFields).catch(() => {});
      })
      .catch((e) => { setAiLoading(false); toast.error(e.message); });
  }, [folderId]);

  // Danh sach bang chung co the co it di sau khi loc -> giu sel trong pham vi
  useEffect(() => { if (sel >= evidence.length) setSel(0); }, [evidence.length, sel]);

  // hover vung data tren to khai -> highlight tren DUNG file nguon da lay data,
  // nhay sang file do va doi mau tab de biet data lay tu file nao (#12).
  const hoverTimer = useRef(null);
  const handleHover = (hl) => {
    if (hoverTimer.current) { clearTimeout(hoverTimer.current); hoverTimer.current = null; }
    if (!hl) { setRightHL([]); setHoverFile(null); return; } // bỏ hover -> ngưng ngay (PdfPreview dừng pan)
    const srcName = hl.src?.fileName || null;
    // Khong biet nguon (thieu/chua match) -> khong highlight bay (tranh highlight nham file trang)
    if (!srcName) { setRightHL([]); setHoverFile(null); return; }
    const idx = evidence.findIndex((f) => f.fileName === srcName);
    if (idx < 0) { setRightHL([]); setHoverFile(null); return; } // nguon da bi loc (file trang/rac)
    // Trễ 800ms rồi mới chuyển file bằng chứng + highlight + pan (lướt nhanh qua field sẽ không giật)
    hoverTimer.current = setTimeout(() => {
      hoverTimer.current = null;
      if (idx !== sel) setSel(idx);
      setHoverFile(srcName);
    const active = evidence[idx]; // file nguon (khong phai file dang mo cu)

    // Gom ứng viên text (nhiều dạng giá trị) để tìm trong text-layer
    const cands = new Set();
    const add = (v) => { if (v != null && String(v).trim().length >= 2) cands.add(String(v).trim()); };
    const addDigits = (v) => { const d = String(v || '').replace(/[^0-9]/g, ''); if (d.length >= 3) add(d); };

    // Giá trị do CHÍNH file đang mở trích ra (quan trọng: invoice "1 BOX" ≠ tờ khai "1 PK")
    let bbox = null;
    if (active && hl.fieldKey) {
      const same = srcFields.find((s) => s.fileName === active.fileName && s.fieldKey === hl.fieldKey
        && (hl.lineIndex == null || s.lineIndex === hl.lineIndex));
      if (same) {
        add(same.value); addDigits(same.value);
        if (same.bx != null) bbox = { page: same.page || 0, bx: same.bx, by: same.by, bw: same.bw, bh: same.bh };
      }
    }

    // Xuất xứ: ưu tiên toạ độ AI (bbox) đúng dòng; nếu thiếu bbox -> dò CHỮ mã nước (chặt) trên invoice.
    const COUNTRY = new Set(['xuat_xu', 'item.xuat_xu']);
    if (COUNTRY.has(hl.fieldKey)) {
      const cc = countryCode(hl.src?.value) || countryCode(hl.value); // mã ISO2 của dòng này
      // bbox đúng dòng (nếu AI có) -> highlight đúng ô + pan tới.
      if (bbox) { setRightHL([{ status: 'MATCH', animate: true, value: '', candidates: [], bbox, tooltip: 'Vị trí lấy dữ liệu' }]); return; }
      // Không có bbox: tìm bbox của 1 dòng COO cùng mã nước trên file đang mở.
      if (cc) {
        const coo = srcFields.find((s) => s.fileName === active.fileName
          && (s.fieldKey === 'item.xuat_xu' || s.fieldKey === 'xuat_xu')
          && s.bx != null && countryCode(s.value) === cc);
        if (coo) {
          setRightHL([{ status: 'MATCH', animate: true, value: '', candidates: [],
            bbox: { page: coo.page || 0, bx: coo.bx, by: coo.by, bw: coo.bw, bh: coo.bh }, tooltip: 'Vị trí lấy dữ liệu' }]);
          return;
        }
        // Vẫn không có toạ độ -> dò chữ mã nước (tight: khớp token đầu ô, tránh dính "USD").
        setRightHL([{ status: 'MATCH', animate: true, tight: true, value: cc, candidates: [cc], tooltip: 'Vị trí lấy dữ liệu' }]);
        return;
      }
      setRightHL([]);
      return;
    }

    add(hl.src?.value); add(hl.value);
    addDigits(hl.value); addDigits(hl.src?.value);
    const num = parseNum(hl.value) ?? parseNum(hl.src?.value);
    if (num != null) {
      add(num.toLocaleString('en-US', { maximumFractionDigits: 4 })); // 28,475.96
      add(num.toLocaleString('vi-VN', { maximumFractionDigits: 4 })); // 28.475,96
    }

    const arr = [...cands];
    if (!arr.length && !bbox) { setRightHL([]); return; }
    // Tổng trị giá: trên invoice có cả "Product Total" và "Shipment Total" cùng số -> neo theo nhãn
    // "Shipment Total" (số cuối cùng) để highlight đúng ô, không dính Product Total.
    const extra = {};
    if (hl.fieldKey === 'tong_tri_gia_hoa_don') {
      extra.tight = true;
      extra.anchor = ['shipment total', 'grand total', 'total amount', 'total value', 'total declared value'];
    }
    // PdfPreview ưu tiên khớp text (chính xác trên PDF có chữ như invoice),
    // nếu không có chữ (AWB scan) mới dùng bbox của AI.
      setRightHL([{ status: 'MATCH', animate: true, value: arr[0], candidates: arr, bbox, tooltip: 'Vị trí lấy dữ liệu', ...extra }]);
    }, 800);
  };

  return (
    <BigModal open={!!cur} onClose={onClose}
      title={cur ? `Đối chiếu — ${cur.fileName}` : ''} subtitle="Tờ khai (trái) ↔ Bằng chứng (phải)"
      icon={<GitCompareArrows size={18} />}>
      {cur && (
        <div className="h-full relative grid grid-cols-1 lg:grid-cols-2">
          <AnimatePresence>{aiLoading && <AiProcessing />}</AnimatePresence>
          {/* Trai: to khai (next/prev qua cac to khai trong CUNG lo) */}
          <div className="min-h-0 border-b lg:border-b-0 lg:border-r border-border p-3 flex flex-col">
            <p className="text-xs font-medium text-text-2 mb-2">
              📄 Tờ khai{decls.length > 1 ? ` (${declIdx + 1}/${decls.length} trong lô)` : ''}
            </p>
            <div className="flex-1 min-h-0">
              <FilePreview files={decls} index={Math.min(declIdx, decls.length - 1)} onIndex={setDeclIdx}
                highlights={highlights} onHover={handleHover} />
            </div>
          </div>

          {/* Phai: bang chung */}
          <div className="min-h-0 p-3 flex flex-col">
            <p className="text-xs font-medium text-text-2 mb-2 flex items-center gap-1.5">
              <FileStack size={13} /> Bằng chứng ({evidence.length})
            </p>

            {loading ? (
              <div className="flex-1"><ContentSkeleton /></div>
            ) : error ? (
              <ErrorState message={error} compact />
            ) : evidence.length === 0 ? (
              <div className="flex-1 grid place-items-center text-text-2 text-sm">Không có file bằng chứng trong lô</div>
            ) : (
              <>
                <div className="flex gap-2 overflow-x-auto pb-2 mb-2 shrink-0">
                  {evidence.map((f, i) => {
                    const isSrc = hoverFile && f.fileName === hoverFile; // file chua data dang hover
                    return (
                    <button key={f.id} onClick={() => setSel(i)}
                      className={`px-3 py-1.5 rounded-lg text-xs whitespace-nowrap border transition-colors
                        ${i === sel ? 'bg-primary text-on-primary border-primary' : 'bg-surface border-border text-text-2 hover:bg-surface-2'}
                        ${isSrc ? 'ring-2 ring-emerald-400 border-emerald-400' : ''}`}>
                      <span className="opacity-70 mr-1">{/_PL[_.]|packing/i.test(f.fileName) ? 'Packing List' : (DOC_LABELS[f.docType] || '')}</span>{f.fileName}
                    </button>
                    );
                  })}
                </div>
                <div className="flex-1 min-h-0">
                  <FilePreview files={evidence} index={sel} onIndex={setSel} allowRotate highlights={rightHL} />
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </BigModal>
  );
}
