import { useEffect, useRef, useState } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import ZoomPanView from './ZoomPanView';
import { ContentSkeleton } from '../ui/Skeleton';
import { api } from '../../lib/api';

pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl;

const STATUS_STYLE = {
  MATCH: { bg: 'rgba(34,197,94,.25)', bd: '#22c55e' },      // khop -> xanh
  MISMATCH: { bg: 'rgba(239,68,68,.22)', bd: '#ef4444' },   // co data nhung SAI -> do
  MISSING: { bg: 'rgba(245,158,11,.28)', bd: '#f59e0b' },   // ko lay duoc / ko co data -> vang
};

const norm = (s) => (s || '').toString().toLowerCase().replace(/\s+/g, ' ').trim();
const noSpace = (s) => norm(s).replace(/\s+/g, '');
// bỏ dấu tiếng Việt để so nhãn/giá trị (Nước xuất xứ -> nuoc xuat xu)
const deacc = (s) => (s || '').toString().normalize('NFD').replace(/[̀-ͯ]/g, '')
  .replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase().replace(/\s+/g, ' ').trim();
const deaccNS = (s) => deacc(s).replace(/\s+/g, '');

// Khớp "lỏng" (dùng cho bằng chứng/bên phải): giữ nguyên hành vi cũ — chứa chuỗi + nhiều ứng viên.
function findLoose(pg, hl) {
  const vN = norm(hl.value);
  if (!(vN.length >= 2 || (hl.candidates && hl.candidates.length))) return null;
  const extra = (hl.candidates || []).flatMap((c) => [noSpace(c), ...norm(c).split(/\s+/).map(noSpace)]);
  const cands = [noSpace(hl.value), ...vN.split(/\s+/).map(noSpace).filter((c) => c.length >= 4), ...extra];
  const uniq = [...new Set(cands.filter((c) => c && c.length >= 2))].sort((a, b) => b.length - a.length);
  return pg.items.find((it) => {
    const iN = norm(it.str);
    if (vN.length >= 2 && iN.includes(vN)) return true;
    const iNS = noSpace(it.str);
    return uniq.some((c) => iNS.includes(c));
  }) || null;
}

// Khớp "chặt" (dùng cho tờ khai/bên trái): ưu tiên Ô bằng ĐÚNG giá trị; nếu nhiều ô -> chọn ô gần NHÃN nhất.
// Tránh giá trị ngắn (US / 2 / DAP) khớp nhầm trong "customs" / địa chỉ / dòng khác.
function findTight(pg, hl) {
  const vNS = deaccNS(hl.value);
  if (!vNS) return findLoose(pg, hl);
  const toks = new Set();
  if (vNS.length >= 2) toks.add(vNS);
  deacc(hl.value).split(/\s+/).forEach((w) => { if (w.length >= 4) toks.add(w); });
  // Thêm các biến thể giá trị (vd Tổng trị giá: "60,462.43" / "60.462,43") để khớp đúng ô
  (hl.candidates || []).forEach((c) => {
    const cNS = deaccNS(c);
    if (cNS.length >= 2) toks.add(cNS);
    deacc(c).split(/\s+/).forEach((w) => { if (w.length >= 4) toks.add(w); });
  });
  const tokList = [...toks];
  const exact = [], loose = [];
  for (const it of pg.items) {
    const iNS = deaccNS(it.str);
    if (!iNS) continue;
    // Token DAU cua o (vd "US - U.S.A." -> "us", "CR - CST RCA" -> "cr") de khop ma nuoc ngan
    // ma van phan biet voi "USD" (token dau = "usd"), tranh highlight nham sang Don gia.
    const firstTok = deacc(it.str).split(/[^a-z0-9]+/).filter(Boolean)[0] || '';
    if (tokList.some((t) => iNS === t || firstTok === t)) exact.push(it);
    else if (tokList.some((t) => t.length >= 4 && iNS.includes(t))) loose.push(it);
  }
  let pool = exact.length ? exact : loose;
  // Khong thay qua token -> thu khop long (chua chuoi); van se bi kiem tra "gan nhan" ben duoi.
  if (!pool.length) { const lo = findLoose(pg, hl); pool = lo ? [lo] : []; }
  if (!pool.length) return null;
  if (!hl.anchor || !hl.anchor.length) return pool[0];
  const anchors = pg.items.filter((it) => { const s = deacc(it.str); return hl.anchor.some((a) => s.includes(a)); });
  if (!anchors.length) return pool[0]; // không có nhãn để kiểm -> giữ ô đầu
  const score = (it, a) => {
    const dy = Math.abs(it.top - a.top);
    const sameRow = dy < (a.h || 10) * 1.3 ? 0 : 1;
    const notRight = it.left >= a.left - 4 ? 0 : 1;
    const below = it.top >= a.top ? 0 : 1;
    return sameRow * 10000 + notRight * 3000 + below * 1500 + dy;
  };
  let best = null, bestA = null, bestS = Infinity;
  for (const it of pool) for (const a of anchors) { const s = score(it, a); if (s < bestS) { bestS = s; best = it; bestA = a; } }
  if (!best) return null;
  // CHỈ chấp nhận nếu ô nằm cạnh nhãn (cùng hàng & bên phải, hoặc ngay dưới nhãn trong ~5 dòng)
  // -> bỏ các highlight dư (ngày đăng ký, barcode, trị giá tính thuế... vì ở xa nhãn tương ứng).
  const h = bestA.h || 10, dy = best.top - bestA.top;
  const near = (Math.abs(dy) < h * 1.5 && best.left >= bestA.left - 4)
            || (dy >= -2 && dy < h * 5);
  return near ? best : null;
}

// keyframes cho highlight nhap nhay (hover nguoc)
if (typeof document !== 'undefined' && !document.getElementById('ddc-hl-style')) {
  const st = document.createElement('style');
  st.id = 'ddc-hl-style';
  st.textContent =
    '@keyframes ddcPulse{0%,100%{box-shadow:0 0 0 0 rgba(34,197,94,.55)}50%{box-shadow:0 0 0 5px rgba(34,197,94,0)}}';
  document.head.appendChild(st);
}

// Tooltip tuy bien (thay cho thuoc tinh title mac dinh cua trinh duyet - hay chap chon/phai cho).
// Hien NGAY khi hover, nam ben PHAI con tro, tu lat sang trai neu tran mep phai.
function getTip() {
  let tip = document.getElementById('ddc-hl-tip');
  if (!tip) {
    tip = document.createElement('div');
    tip.id = 'ddc-hl-tip';
    tip.style.cssText = 'position:fixed;z-index:99999;max-width:340px;padding:7px 10px;border-radius:8px;'
      + 'background:rgba(17,24,39,.97);color:#fff;font-size:12px;line-height:1.45;white-space:pre-line;'
      + 'box-shadow:0 6px 20px rgba(0,0,0,.35);pointer-events:none;display:none;';
    document.body.appendChild(tip);
  }
  return tip;
}
function hideTip() { const t = document.getElementById('ddc-hl-tip'); if (t) t.style.display = 'none'; }
function moveTip(e) {
  const tip = getTip();
  const r = tip.getBoundingClientRect();
  let x = e.clientX + 16;                 // ben PHAI con tro
  let y = e.clientY + 14;
  if (x + r.width > window.innerWidth - 8) x = e.clientX - r.width - 16; // tran phai -> lat trai
  if (y + r.height > window.innerHeight - 8) y = window.innerHeight - r.height - 8;
  if (y < 8) y = 8;
  tip.style.left = x + 'px';
  tip.style.top = y + 'px';
}

/**
 * Preview PDF (canvas). highlights = [{value, status, tooltip}] -> do chu trong text-layer,
 * ve khung mau + tooltip khi re chuot.
 */
// Kiem tra canvas co "gan nhu trang" khong (de phat hien pdf.js render hong)
function canvasBlank(canvas) {
  try {
    const ctx = canvas.getContext('2d');
    const { width: w, height: h } = canvas;
    const data = ctx.getImageData(0, 0, w, h).data;
    let nonWhite = 0;
    const step = Math.max(4, Math.floor((w * h) / 20000) * 4); // lay mau thua
    for (let i = 0; i < data.length; i += step) {
      if (data[i] < 245 || data[i + 1] < 245 || data[i + 2] < 245) { nonWhite++; if (nonWhite > 40) return false; }
    }
    return true;
  } catch { return false; }
}

export default function PdfPreview({ src, path, rotation = 0, highlights = [], onHover }) {
  const hostRef = useRef(null);
  const zpRef = useRef(null); // ZoomPanView: để tự pan tới ô data khi hover
  const pagesRef = useRef([]); // [{overlay, items:[{str,left,top,w,h}]}]
  const onHoverRef = useRef(onHover);
  onHoverRef.current = onHover;
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [nonce, setNonce] = useState(0);
  const [imageMode, setImageMode] = useState(false); // #9b fallback: render bang anh tu server

  useEffect(() => { setImageMode(false); }, [src]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true); setError('');
    pagesRef.current = [];

    // ---- Che do ANH (fallback): render tung trang bang <img> tu server ----
    if (imageMode) {
      (async () => {
        try {
          const host = hostRef.current; if (!host) return;
          host.innerHTML = '';
          const pages = [];
          // tai lan luot cho den khi het trang (server tra 404/loi khi vuot)
          for (let i = 0; i < 60; i++) {
            const url = api.filePageImageUrl(path, i);
            // eslint-disable-next-line no-await-in-loop
            const ok = await new Promise((resolve) => {
              const im = new Image();
              im.onload = () => {
                const wrap = document.createElement('div');
                wrap.style.cssText = `position:relative;width:${im.naturalWidth}px;height:${im.naturalHeight}px;margin:0 auto 10px;`;
                im.style.cssText = 'display:block;box-shadow:0 1px 6px rgba(0,0,0,.15)';
                wrap.appendChild(im);
                const overlay = document.createElement('div');
                overlay.style.cssText = 'position:absolute;inset:0;pointer-events:none';
                wrap.appendChild(overlay);
                host.appendChild(wrap);
                pages.push({ overlay, items: [], width: im.naturalWidth, height: im.naturalHeight, top: wrap.offsetTop, left: wrap.offsetLeft });
                resolve(true);
              };
              im.onerror = () => resolve(false);
              im.src = url;
            });
            if (cancelled) return;
            if (!ok) break;
          }
          pagesRef.current = pages;
          setNonce((n) => n + 1);
          if (!pages.length) setError('Không hiển thị được file này.');
        } catch (e) { if (!cancelled) setError(e.message); }
        finally { if (!cancelled) setLoading(false); }
      })();
      return () => { cancelled = true; };
    }

    // ---- Che do PDF (pdf.js) ----
    (async () => {
      try {
        const res = await fetch(src);
        if (!res.ok) {
          let msg = 'Lỗi ' + res.status;
          try { const j = await res.json(); if (j && j.message) msg = j.message; } catch { /* */ }
          throw new Error(msg);
        }
        const buf = await res.arrayBuffer();
        const pdf = await pdfjsLib.getDocument({ data: buf }).promise;
        if (cancelled) return;
        const host = hostRef.current;
        if (!host) return;
        host.innerHTML = '';
        const pages = [];
        let anyContent = false;
        for (let i = 1; i <= pdf.numPages; i++) {
          const page = await pdf.getPage(i);
          const viewport = page.getViewport({ scale: 2, rotation });

          const wrap = document.createElement('div');
          wrap.style.cssText = `position:relative;width:${viewport.width}px;height:${viewport.height}px;margin:0 auto 10px;`;
          const canvas = document.createElement('canvas');
          canvas.width = viewport.width; canvas.height = viewport.height;
          canvas.style.cssText = 'display:block;background:#fff;box-shadow:0 1px 6px rgba(0,0,0,.15)';
          wrap.appendChild(canvas);

          const overlay = document.createElement('div');
          overlay.style.cssText = 'position:absolute;inset:0;pointer-events:none';
          wrap.appendChild(overlay);
          host.appendChild(wrap);

          await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;
          if (cancelled) return;
          if (!anyContent && !canvasBlank(canvas)) anyContent = true;

          // vi tri cac doan chu
          const tc = await page.getTextContent();
          const items = [];
          for (const it of tc.items) {
            if (!it.str || !it.str.trim()) continue;
            const t = pdfjsLib.Util.transform(viewport.transform, it.transform);
            const h = Math.hypot(t[2], t[3]);
            const w = it.width * viewport.scale;
            items.push({ str: it.str, left: t[4], top: t[5] - h, w, h });
          }
          pages.push({ overlay, items, width: viewport.width, height: viewport.height, top: wrap.offsetTop, left: wrap.offsetLeft });
        }
        // pdf.js render ra TRANG het (va co trang) -> tu chuyen sang che do anh
        if (!anyContent && pdf.numPages > 0 && path) { setImageMode(true); return; }
        pagesRef.current = pages;
        setNonce((n) => n + 1);
      } catch (e) {
        // pdf.js loi han -> thu che do anh neu co path
        if (!cancelled) {
          if (path) { setImageMode(true); return; }
          setError(e.message);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [src, rotation, imageMode, path]);

  // ve highlight khi co ket qua / sau render
  useEffect(() => {
    const pages = pagesRef.current;
    if (!pages.length) return;
    hideTip(); // ve lai highlight -> an tooltip cu (tranh ket lai khi doi trang/ket qua)
    const drawBox = (pg, left, top, w, h, hl) => {
      const st = STATUS_STYLE[hl.status] || STATUS_STYLE.MISSING;
      const box = document.createElement('div');
      box.style.cssText = `position:absolute;left:${left - 1}px;top:${top - 1}px;` +
        `width:${w + 2}px;height:${h + 2}px;background:${st.bg};` +
        `border:1.5px solid ${st.bd};border-radius:2px;pointer-events:auto;cursor:help;` +
        (hl.animate ? 'animation:ddcPulse 1.1s ease-in-out infinite;' : '');
      // Tooltip tuy bien: hien ngay khi hover, bam theo con tro (ben phai).
      if (hl.tooltip) {
        box.addEventListener('mouseenter', (e) => { const t = getTip(); t.textContent = hl.tooltip; t.style.display = 'block'; moveTip(e); });
        box.addEventListener('mousemove', moveTip);
        box.addEventListener('mouseleave', hideTip);
      }
      if (onHoverRef.current) {
        box.addEventListener('mouseenter', () => onHoverRef.current && onHoverRef.current(hl));
        box.addEventListener('mouseleave', () => onHoverRef.current && onHoverRef.current(null));
      }
      pg.overlay.appendChild(box);
    };
    let focusTarget = null; // ô cần pan tới (highlight đang 'animate' = hover từ tờ khai)
    for (let pi = 0; pi < pages.length; pi++) {
      const pg = pages[pi];
      pg.overlay.innerHTML = '';
      if (!highlights.length) continue;
      for (const hl of highlights) {
        // 1) Uu tien khop chu trong text-layer.
        //    - To khai (hl.tight): khop O chinh xac + mo neo theo nhan (tranh khop nham gia tri ngan).
        //    - Bang chung (bên phai): khop long nhu cu.
        const item = hl.tight ? findTight(pg, hl) : findLoose(pg, hl);
        if (item) {
          drawBox(pg, item.left, item.top, item.w, item.h, hl);
          if (hl.animate) focusTarget = { x: pg.left + item.left, y: pg.top + item.top, w: item.w, h: item.h };
          continue;
        }
        // 2) Khong tim thay chu (vd AWB scan) -> dung toa do bbox cua AI
        if (hl.bbox && hl.bbox.bx != null && (hl.bbox.page ?? 0) === pi) {
          const bl = hl.bbox.bx * pg.width, bt = hl.bbox.by * pg.height, bw = hl.bbox.bw * pg.width, bh = hl.bbox.bh * pg.height;
          drawBox(pg, bl, bt, bw, bh, hl);
          if (hl.animate) focusTarget = { x: pg.left + bl, y: pg.top + bt, w: bw, h: bh };
        }
      }
    }
    // Hover từ tờ khai -> pan mượt đưa ô data vào giữa khung; bỏ hover -> ngưng ngay.
    const hadAnimate = highlights.some((h) => h.animate);
    if (focusTarget) {
      const r = focusTarget;
      setTimeout(() => { if (zpRef.current) zpRef.current.focusRect(r); }, 60);
    } else if (!hadAnimate && zpRef.current) {
      zpRef.current.stop();
    }
  }, [highlights, nonce]);

  return (
    <div className="h-full relative">
      {loading && <div className="absolute inset-0 z-10 bg-surface"><ContentSkeleton /></div>}
      {error && (
        <div className="absolute inset-0 z-20 grid place-items-center bg-surface p-6">
          <p className="text-red-500 text-sm text-center max-w-md">{error}</p>
        </div>
      )}
      {/* #9b: nut chuyen che do khi pdf.js hien trang (render bang anh server) */}
      {path && (
        <button type="button" onClick={() => setImageMode((v) => !v)}
          className="absolute top-2 right-2 z-20 text-xs px-2 py-1 rounded-lg border border-border bg-surface/90 text-text-2 hover:text-text shadow-sm"
          title="Nếu trang bị trắng, bấm để xem bằng ảnh">
          {imageMode ? 'Xem PDF' : 'Xem bằng ảnh'}
        </button>
      )}
      <ZoomPanView ref={zpRef} className="h-full" fitOnLoad fitKey={`${src}|${rotation}|${imageMode}`}>
        <div ref={hostRef} className="p-3" />
      </ZoomPanView>
    </div>
  );
}
